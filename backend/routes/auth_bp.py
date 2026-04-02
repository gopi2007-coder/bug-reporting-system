from flask import Blueprint, jsonify, request
from models import db, User, UserToken, LoginAttempt, TwoFASession
from datetime import datetime, timedelta
import jwt
import os
import secrets
# import pyotp  # Not used in basic 2FA implementation

# Configuration
SECRET_KEY = os.getenv('SECRET_KEY', 'your-secret-key-change-in-production')
TOKEN_EXPIRY = 7  # days
ADMIN_2FA_SECRET = '050707'  # Secret key for admin 2FA

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

# ========== HELPER FUNCTIONS ==========

def generate_token(user_id):
    """Generate JWT token"""
    payload = {
        'user_id': user_id,
        'iat': datetime.utcnow(),
        'exp': datetime.utcnow() + timedelta(days=TOKEN_EXPIRY)
    }
    token = jwt.encode(payload, SECRET_KEY, algorithm='HS256')
    return token

def verify_token(token):
    """Verify JWT token"""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

def get_client_ip():
    """Get client IP address"""
    if request.headers.getlist("X-Forwarded-For"):
        return request.headers.getlist("X-Forwarded-For")[0]
    return request.remote_addr

def log_login_attempt(email, success):
    """Log login attempt"""
    attempt = LoginAttempt(
        email=email,
        ip_address=get_client_ip(),
        success=success
    )
    db.session.add(attempt)
    db.session.commit()

# ========== LOGIN ENDPOINTS ==========

@auth_bp.route('/login', methods=['POST'])
def login():
    """Login endpoint for both user and admin"""
    data = request.get_json()
    
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({'error': 'Email and password are required'}), 400
    
    email = data.get('email')
    password = data.get('password')
    
    user = User.query.filter_by(email=email).first()
    
    if not user or not user.verify_password(password):
        log_login_attempt(email, False)
        return jsonify({'error': 'Invalid email or password'}), 401
    
    if user.status != 'active':
        log_login_attempt(email, False)
        return jsonify({'error': 'User account is not active'}), 403
    
    log_login_attempt(email, True)
    
    # Check if admin requires 2FA
    if user.role == 'admin' and user.is_2fa_enabled:
        # Generate 2FA session token
        session_token = secrets.token_urlsafe(32)
        twofa_session = TwoFASession(
            user_id=user.id,
            session_token=session_token,
            ip_address=get_client_ip(),
            expires_at=datetime.utcnow() + timedelta(minutes=10)
        )
        db.session.add(twofa_session)
        db.session.commit()
        
        return jsonify({
            'message': '2FA required',
            'session_token': session_token,
            'user_id': user.id,
            'email': user.email,
            'role': user.role
        }), 202
    
    # Regular login (user or admin without 2FA)
    token = generate_token(user.id)
    user.last_login = datetime.utcnow()
    db.session.commit()
    
    return jsonify({
        'message': 'Login successful',
        'token': token,
        'user': {
            'id': user.id,
            'email': user.email,
            'role': user.role,
            'status': user.status
        }
    }), 200

@auth_bp.route('/verify-2fa', methods=['POST'])
def verify_2fa():
    """Verify 2FA code for admin login"""
    data = request.get_json()
    
    if not data or not data.get('session_token') or not data.get('secret_key'):
        return jsonify({'error': 'Session token and secret key are required'}), 400
    
    session_token = data.get('session_token')
    secret_key = data.get('secret_key')
    
    # Verify the secret key
    if secret_key != ADMIN_2FA_SECRET:
        return jsonify({'error': 'Invalid 2FA secret key'}), 401
    
    # Get 2FA session
    twofa_session = TwoFASession.query.filter_by(
        session_token=session_token,
        verified=False
    ).first()
    
    if not twofa_session:
        return jsonify({'error': 'Invalid or expired session'}), 401
    
    if twofa_session.expires_at < datetime.utcnow():
        db.session.delete(twofa_session)
        db.session.commit()
        return jsonify({'error': 'Session expired'}), 401
    
    # Mark session as verified and get user
    twofa_session.verified = True
    user = User.query.get(twofa_session.user_id)
    user.last_login = datetime.utcnow()
    db.session.commit()
    
    # Generate login token
    token = generate_token(user.id)
    
    return jsonify({
        'message': '2FA verification successful',
        'token': token,
        'user': {
            'id': user.id,
            'email': user.email,
            'role': user.role,
            'status': user.status
        }
    }), 200

@auth_bp.route('/register', methods=['POST'])
def register():
    """Register new user"""
    data = request.get_json()
    
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({'error': 'Email and password are required'}), 400
    
    email = data.get('email')
    password = data.get('password')
    confirm_password = data.get('confirm_password')
    role = data.get('role', 'user')  # Allow selecting role, default to user
    
    # Validate password and confirmation
    if password != confirm_password:
        return jsonify({'error': 'Passwords do not match'}), 400
    
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    
    # Validate role
    if role not in ['user', 'admin', 'developer']:
        return jsonify({'error': 'Invalid role. Must be user, developer, or admin'}), 400
    
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already registered'}), 400
    
    user = User(
        email=email,
        role=role,
        status='active'
    )
    user.set_password(password)
    
    db.session.add(user)
    db.session.commit()
    
    # Generate initial token
    token = generate_token(user.id)
    
    return jsonify({
        'message': 'User registered successfully',
        'token': token,
        'user': {
            'id': user.id,
            'email': user.email,
            'role': user.role,
            'status': user.status
        }
    }), 201

# ========== TOKEN & SESSION ENDPOINTS ==========

@auth_bp.route('/verify-token', methods=['POST'])
def verify_token_endpoint():
    """Verify if token is valid"""
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    
    if not token:
        return jsonify({'error': 'Token required'}), 400
    
    payload = verify_token(token)
    
    if not payload:
        return jsonify({'error': 'Invalid or expired token'}), 401
    
    user = User.query.get(payload['user_id'])
    
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    return jsonify({
        'valid': True,
        'user': {
            'id': user.id,
            'email': user.email,
            'role': user.role,
            'status': user.status
        }
    }), 200

@auth_bp.route('/logout', methods=['POST'])
def logout():
    """Logout user"""
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    
    if not token:
        return jsonify({'error': 'Token required'}), 400
    
    payload = verify_token(token)
    
    if not payload:
        return jsonify({'error': 'Invalid token'}), 401
    
    return jsonify({'message': 'Logout successful'}), 200

@auth_bp.route('/profile', methods=['GET'])
def get_profile():
    """Get current user profile"""
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    
    if not token:
        return jsonify({'error': 'Token required'}), 400
    
    payload = verify_token(token)
    
    if not payload:
        return jsonify({'error': 'Invalid or expired token'}), 401
    
    user = User.query.get(payload['user_id'])
    
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    return jsonify(user.to_dict()), 200

@auth_bp.route('/enable-2fa', methods=['POST'])
def enable_2fa():
    """Enable 2FA for admin user"""
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    
    if not token:
        return jsonify({'error': 'Token required'}), 400
    
    payload = verify_token(token)
    
    if not payload:
        return jsonify({'error': 'Invalid or expired token'}), 401
    
    user = User.query.get(payload['user_id'])
    
    if not user or user.role != 'admin':
        return jsonify({'error': 'Only admins can enable 2FA'}), 403
    
    user.is_2fa_enabled = True
    user.twofa_secret = ADMIN_2FA_SECRET
    db.session.commit()
    
    return jsonify({
        'message': '2FA enabled successfully',
        'user': user.to_dict(include_2fa=True)
    }), 200

@auth_bp.route('/disable-2fa', methods=['POST'])
def disable_2fa():
    """Disable 2FA for admin user"""
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    
    if not token:
        return jsonify({'error': 'Token required'}), 400
    
    payload = verify_token(token)
    
    if not payload:
        return jsonify({'error': 'Invalid or expired token'}), 401
    
    user = User.query.get(payload['user_id'])
    
    if not user or user.role != 'admin':
        return jsonify({'error': 'Only admins can disable 2FA'}), 403
    
    user.is_2fa_enabled = False
    user.twofa_secret = None
    db.session.commit()
    
    return jsonify({
        'message': '2FA disabled successfully',
        'user': user.to_dict(include_2fa=True)
    }), 200
