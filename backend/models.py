from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import json
import hashlib
import secrets

db = SQLAlchemy()

# Simple password hashing for offline use (when bcrypt is unavailable)
def hash_password(password):
    """Hash password using SHA256 with salt"""
    salt = secrets.token_hex(32)
    hash_obj = hashlib.sha256((salt + password).encode())
    return f"{salt}${hash_obj.hexdigest()}"

def verify_password_hash(password, hash_string):
    """Verify password against hash"""
    try:
        salt, hash_hex = hash_string.split('$')
        hash_obj = hashlib.sha256((salt + password).encode())
        return hash_obj.hexdigest() == hash_hex
    except:
        return False

class User(db.Model):
    """User model for bug reporting system"""
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), default='user')  # user, developer, admin
    status = db.Column(db.String(20), default='active')  # active, inactive, suspended
    
    # 2FA Fields for admin users
    is_2fa_enabled = db.Column(db.Boolean, default=False)
    twofa_secret = db.Column(db.String(255), nullable=True)  # Secret key for 2FA
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_login = db.Column(db.DateTime, nullable=True)
    
    # Relationships
    tokens = db.relationship('UserToken', backref='user', lazy=True, cascade='all, delete-orphan')
    created_bugs = db.relationship('Bug', foreign_keys='Bug.created_by', viewonly=True)
    assigned_bugs = db.relationship('Bug', foreign_keys='Bug.assigned_to', viewonly=True)
    comments = db.relationship('Comment', backref='author', lazy=True, cascade='all, delete-orphan')
    uploaded_attachments = db.relationship('Attachment', backref='uploader', lazy=True)
    status_changes = db.relationship('StatusHistory', backref='changed_by_user', lazy=True)
    audit_logs = db.relationship('AuditLog', backref='user', lazy=True)
    
    def set_password(self, password):
        """Hash and set password"""
        self.password_hash = hash_password(password)
    
    def verify_password(self, password):
        """Verify password against hash"""
        return verify_password_hash(password, self.password_hash)
    
    def to_dict(self, include_2fa=False):
        data = {
            'id': self.id,
            'email': self.email,
            'role': self.role,
            'status': self.status,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'last_login': self.last_login.isoformat() if self.last_login else None
        }
        if include_2fa and self.role == 'admin':
            data['is_2fa_enabled'] = self.is_2fa_enabled
        return data

class UserToken(db.Model):
    """User authentication tokens"""
    __tablename__ = 'user_tokens'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    token = db.Column(db.String(255), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'token': self.token,
            'expires_at': self.expires_at.isoformat(),
            'created_at': self.created_at.isoformat()
        }

class Bug(db.Model):
    """Bug model for tracking issues"""
    __tablename__ = 'bugs'
    
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(255), nullable=False, index=True)
    description = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(50), default='pending', index=True)  # pending, open, in_progress, resolved, closed
    severity = db.Column(db.String(50), default='medium')  # low, medium, high, critical
    priority = db.Column(db.String(50), default='medium')  # low, medium, high, urgent
    created_by = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=False)
    assigned_to = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    due_date = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    resolved_at = db.Column(db.DateTime, nullable=True)
    
    # Relationships
    creator = db.relationship('User', foreign_keys=[created_by], backref='bugs_created')
    assigned_developer = db.relationship('User', foreign_keys=[assigned_to], backref='bugs_assigned')
    comments = db.relationship('Comment', backref='bug', lazy=True, cascade='all, delete-orphan')
    status_history = db.relationship('StatusHistory', backref='bug', lazy=True, cascade='all, delete-orphan')
    attachments = db.relationship('Attachment', backref='bug', lazy=True, cascade='all, delete-orphan')
    labels = db.relationship('Label', secondary='bug_labels', backref='bugs', lazy=True)
    
    def to_dict(self, include_comments=False, include_attachments=False):
        # Build creator info
        creator_data = None
        if self.created_by:
            creator = User.query.get(self.created_by)
            if creator:
                creator_data = {
                    'id': creator.id,
                    'email': creator.email,
                    'role': creator.role
                }
        
        # Build assigned_to info
        assigned_data = None
        if self.assigned_to:
            assigned = User.query.get(self.assigned_to)
            if assigned:
                assigned_data = {
                    'id': assigned.id,
                    'email': assigned.email,
                    'role': assigned.role
                }
        
        data = {
            'id': self.id,
            'title': self.title,
            'description': self.description,
            'status': self.status,
            'severity': self.severity,
            'priority': self.priority,
            'created_by': creator_data,
            'assigned_to': assigned_data,
            'due_date': self.due_date.isoformat() if self.due_date else None,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
            'resolved_at': self.resolved_at.isoformat() if self.resolved_at else None,
            'labels': [label.to_dict() for label in self.labels]
        }
        if include_comments:
            data['comments'] = [comment.to_dict() for comment in self.comments]
        if include_attachments:
            data['attachments'] = [attachment.to_dict() for attachment in self.attachments]
        return data

class Comment(db.Model):
    """Comment model for bug discussions"""
    __tablename__ = 'comments'
    
    id = db.Column(db.Integer, primary_key=True)
    comment = db.Column(db.Text, nullable=False)
    bug_id = db.Column(db.Integer, db.ForeignKey('bugs.id', ondelete='CASCADE'), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=False)
    is_internal = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'comment': self.comment,
            'bug_id': self.bug_id,
            'author': self.author.to_dict() if self.author else None,
            'is_internal': self.is_internal,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat()
        }

class StatusHistory(db.Model):
    """Status history tracking for bugs"""
    __tablename__ = 'status_history'
    
    id = db.Column(db.Integer, primary_key=True)
    bug_id = db.Column(db.Integer, db.ForeignKey('bugs.id', ondelete='CASCADE'), nullable=False, index=True)
    old_status = db.Column(db.String(50), nullable=True)
    new_status = db.Column(db.String(50), nullable=False)
    changed_by = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=False)
    change_reason = db.Column(db.Text, nullable=True)
    changed_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'bug_id': self.bug_id,
            'old_status': self.old_status,
            'new_status': self.new_status,
            'changed_by': self.changed_by_user.to_dict() if self.changed_by_user else None,
            'change_reason': self.change_reason,
            'changed_at': self.changed_at.isoformat()
        }

class Attachment(db.Model):
    """Attachment model for bug files"""
    __tablename__ = 'attachments'
    
    id = db.Column(db.Integer, primary_key=True)
    bug_id = db.Column(db.Integer, db.ForeignKey('bugs.id', ondelete='CASCADE'), nullable=False, index=True)
    file_name = db.Column(db.String(255), nullable=False)
    file_url = db.Column(db.String(500), nullable=False)
    file_type = db.Column(db.String(50), nullable=True)
    file_size = db.Column(db.Integer, nullable=True)
    uploaded_by = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=False)
    uploaded_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'bug_id': self.bug_id,
            'file_name': self.file_name,
            'file_url': self.file_url,
            'file_type': self.file_type,
            'file_size': self.file_size,
            'uploaded_by': self.uploader.to_dict() if self.uploader else None,
            'uploaded_at': self.uploaded_at.isoformat()
        }

# Association table for bugs and labels
bug_labels = db.Table(
    'bug_labels',
    db.Column('bug_id', db.Integer, db.ForeignKey('bugs.id', ondelete='CASCADE'), primary_key=True),
    db.Column('label_id', db.Integer, db.ForeignKey('labels.id', ondelete='CASCADE'), primary_key=True)
)

class Label(db.Model):
    """Label model for bug tagging"""
    __tablename__ = 'labels'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), unique=True, nullable=False, index=True)
    color = db.Column(db.String(7), default='#808080')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'color': self.color,
            'created_at': self.created_at.isoformat()
        }

class AuditLog(db.Model):
    """Audit log model for tracking user actions"""
    __tablename__ = 'audit_logs'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    action = db.Column(db.String(50), nullable=False)  # create, read, update, delete
    entity = db.Column(db.String(50), nullable=False)  # bug, comment, user, etc.
    entity_id = db.Column(db.Integer, nullable=True)
    ip_address = db.Column(db.String(45), nullable=True)
    change_details = db.Column(db.JSON, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'action': self.action,
            'entity': self.entity,
            'entity_id': self.entity_id,
            'ip_address': self.ip_address,
            'change_details': self.change_details,
            'created_at': self.created_at.isoformat()
        }

class LoginAttempt(db.Model):
    """Login attempts tracking"""
    __tablename__ = 'login_attempts'
    
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), nullable=False, index=True)
    ip_address = db.Column(db.String(45), nullable=True)
    success = db.Column(db.Boolean, default=False)
    attempt_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'email': self.email,
            'ip_address': self.ip_address,
            'success': self.success,
            'attempt_at': self.attempt_at.isoformat()
        }

class TwoFASession(db.Model):
    """2FA verification sessions for admin users"""
    __tablename__ = 'twofa_sessions'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    session_token = db.Column(db.String(255), unique=True, nullable=False, index=True)
    verified = db.Column(db.Boolean, default=False)
    ip_address = db.Column(db.String(45), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'session_token': self.session_token,
            'verified': self.verified,
            'ip_address': self.ip_address,
            'created_at': self.created_at.isoformat(),
            'expires_at': self.expires_at.isoformat()
        }
