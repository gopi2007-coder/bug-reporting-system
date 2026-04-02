from flask import Blueprint, jsonify, request
from models import db, User, Bug, Comment, StatusHistory, Attachment
from datetime import datetime
from pathlib import Path
from sqlalchemy import or_
from uuid import uuid4
from werkzeug.utils import secure_filename

bp = Blueprint('api', __name__, url_prefix='/api')

UPLOADS_DIR = Path(__file__).resolve().parents[2] / 'frontend' / 'uploads'


def parse_int_id(value):
    """Convert incoming id values to integers for reliable comparisons."""
    try:
        return int(value)
    except (TypeError, ValueError):
        return None

# =========== USER ENDPOINTS ===========

@bp.route('/users', methods=['GET'])
def get_users():
    """Get all users"""
    users = User.query.all()
    return jsonify([user.to_dict() for user in users])

@bp.route('/users', methods=['POST'])
def create_user():
    """Create a new user"""
    data = request.get_json()
    
    if not data or not data.get('username') or not data.get('email'):
        return jsonify({'error': 'Missing required fields'}), 400
    
    if User.query.filter_by(username=data['username']).first():
        return jsonify({'error': 'Username already exists'}), 400
    
    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Email already exists'}), 400
    
    user = User(
        username=data['username'],
        email=data['email'],
        password_hash=data.get('password', 'default_password'),
        full_name=data.get('full_name', ''),
        role=data.get('role', 'user')
    )
    
    db.session.add(user)
    db.session.commit()
    
    return jsonify(user.to_dict()), 201

@bp.route('/users/<int:user_id>', methods=['GET'])
def get_user(user_id):
    """Get a specific user"""
    user = User.query.get_or_404(user_id)
    return jsonify(user.to_dict())

@bp.route('/users/<int:user_id>', methods=['PUT'])
def update_user(user_id):
    """Update a user"""
    user = User.query.get_or_404(user_id)
    data = request.get_json()
    
    user.full_name = data.get('full_name', user.full_name)
    user.role = data.get('role', user.role)
    user.updated_at = datetime.utcnow()
    
    db.session.commit()
    return jsonify(user.to_dict())

@bp.route('/users/<int:user_id>', methods=['DELETE'])
def delete_user(user_id):
    """Delete a user"""
    user = User.query.get_or_404(user_id)
    db.session.delete(user)
    db.session.commit()
    return '', 204

# =========== BUG ENDPOINTS ===========

@bp.route('/bugs', methods=['GET'])
def get_bugs():
    """Get all bugs with optional filtering"""
    status = request.args.get('status')
    severity = request.args.get('severity')
    reporter_id = request.args.get('reporter_id')
    assigned_to = request.args.get('assigned_to')
    
    query = Bug.query
    
    if status:
        query = query.filter_by(status=status)
    if severity:
        query = query.filter_by(severity=severity)
    if reporter_id:
        query = query.filter_by(reporter_id=reporter_id)
    if assigned_to:
        query = query.filter_by(assigned_to=assigned_to)
    
    bugs = query.order_by(Bug.created_at.desc()).all()
    return jsonify([bug.to_dict() for bug in bugs])

@bp.route('/bugs', methods=['POST'])
def create_bug():
    """Create a new bug report"""
    data = request.get_json()
    try:
        import sys
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass
    print(f"📥 Received bug creation request: {data}")  # Debug log
    
    if not data or not data.get('title') or not data.get('description'):
        error_msg = 'Missing required fields: title and description'
        print(f"❌ {error_msg}")
        return jsonify({'error': error_msg}), 400
    
    # Get user ID from request
    created_by = data.get('created_by')
    if not created_by:
        error_msg = 'User ID (created_by) is required'
        print(f"❌ {error_msg}")
        return jsonify({'error': error_msg}), 400
    
    # Verify user exists
    user = User.query.get(created_by)
    if not user:
        error_msg = f'User with ID {created_by} not found'
        print(f"❌ {error_msg}. Available users: {[u.id for u in User.query.all()]}")
        return jsonify({'error': error_msg}), 400
    
    try:
        print(f"✅ Creating bug with title: {data['title']}, created_by: {created_by}")
        bug = Bug(
            title=data['title'],
            description=data['description'],
            status=data.get('status', 'pending'),
            severity=data.get('severity', 'medium'),
            priority=data.get('priority', 'medium'),
            created_by=created_by
        )
        
        print(f"🔍 Bug object created: id={bug.id}, title={bug.title}")
        db.session.add(bug)
        db.session.commit()
        print(f"✅ Bug saved successfully with ID: {bug.id}")
        
        return jsonify(bug.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        error_msg = f'Failed to create bug: {str(e)}'
        print(f"❌ {error_msg}\nFull error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': error_msg}), 500

@bp.route('/bugs/<int:bug_id>', methods=['GET'])
def get_bug(bug_id):
    """Get a specific bug with comments"""
    bug = Bug.query.get_or_404(bug_id)
    return jsonify(bug.to_dict(include_comments=True))

@bp.route('/bugs/<int:bug_id>', methods=['PUT'])
def update_bug(bug_id):
    """Update a bug - only admins can update status"""
    try:
        bug = Bug.query.get_or_404(bug_id)
        data = request.get_json()
        
        # Check if user is trying to update status
        if 'status' in data:
            # For now, we'll allow status updates without strict auth check
            # In production, validate JWT token and check user role
            pass
        
        old_status = bug.status
        
        # Only update fields that are provided
        if 'title' in data:
            bug.title = data['title']
        if 'description' in data:
            bug.description = data['description']
        if 'severity' in data:
            bug.severity = data['severity']
        if 'assigned_to' in data:
            bug.assigned_to = data['assigned_to']
        
        bug.updated_at = datetime.utcnow()
        
        # Update status and track history
        if 'status' in data and data['status'] != old_status:
            bug.status = data['status']
            
            if data['status'] == 'resolved':
                bug.resolved_at = datetime.utcnow()
            
            # Create status history record
            status_change = StatusHistory(
                bug_id=bug_id,
                old_status=old_status,
                new_status=data['status'],
                changed_by=data.get('changed_by', 1),
                change_reason=data.get('reason', '')
            )
            db.session.add(status_change)
        
        db.session.commit()
        return jsonify(bug.to_dict()), 200
    except Exception as e:
        db.session.rollback()
        print(f"ERROR in update_bug: {str(e)}")
        return jsonify({'error': f'Error updating bug: {str(e)}'}), 500

@bp.route('/bugs/<int:bug_id>', methods=['DELETE'])
def delete_bug(bug_id):
    """Delete a bug"""
    bug = Bug.query.get_or_404(bug_id)
    db.session.delete(bug)
    db.session.commit()
    return '', 204

@bp.route('/bugs/<int:bug_id>/assign', methods=['POST'])
def assign_bug(bug_id):
    """Assign a bug to a developer"""
    bug = Bug.query.get_or_404(bug_id)
    data = request.get_json()
    
    developer_id = data.get('assigned_to')
    if not developer_id:
        return jsonify({'error': 'Developer ID required'}), 400
    
    bug.assigned_to = developer_id
    bug.updated_at = datetime.utcnow()
    db.session.commit()
    
    return jsonify(bug.to_dict())

# =========== COMMENT ENDPOINTS ===========

@bp.route('/bugs/<int:bug_id>/comments', methods=['GET'])
def get_bug_comments(bug_id):
    """Get all comments for a bug"""
    bug = Bug.query.get_or_404(bug_id)
    comments = Comment.query.filter_by(bug_id=bug_id).order_by(Comment.created_at).all()
    return jsonify([comment.to_dict() for comment in comments])

@bp.route('/bugs/<int:bug_id>/comments', methods=['POST'])
def add_comment(bug_id):
    """Add a comment to a bug"""
    bug = Bug.query.get_or_404(bug_id)
    data = request.get_json()
    
    if not data or not data.get('comment'):
        return jsonify({'error': 'Comment content required'}), 400
    
    comment = Comment(
        comment=data['comment'],
        bug_id=bug_id,
        user_id=data.get('user_id', 1),
        is_internal=data.get('is_internal', False)
    )
    
    db.session.add(comment)
    db.session.commit()
    
    return jsonify(comment.to_dict()), 201

@bp.route('/comments/<int:comment_id>', methods=['PUT'])
def update_comment(comment_id):
    """Update a comment"""
    comment = Comment.query.get_or_404(comment_id)
    data = request.get_json()
    
    comment.comment = data.get('comment', comment.comment)
    comment.updated_at = datetime.utcnow()
    
    db.session.commit()
    return jsonify(comment.to_dict())

@bp.route('/comments/<int:comment_id>', methods=['DELETE'])
def delete_comment(comment_id):
    """Delete a comment"""
    comment = Comment.query.get_or_404(comment_id)
    db.session.delete(comment)
    db.session.commit()
    return '', 204

# =========== STATUS HISTORY ENDPOINTS ===========

@bp.route('/bugs/<int:bug_id>/status-history', methods=['GET'])
def get_status_history(bug_id):
    """Get status history for a bug"""
    bug = Bug.query.get_or_404(bug_id)
    history = StatusHistory.query.filter_by(bug_id=bug_id).order_by(StatusHistory.changed_at).all()
    return jsonify([record.to_dict() for record in history])

# =========== STATISTICS ENDPOINTS ===========

@bp.route('/stats/bugs-by-status', methods=['GET'])
def bugs_by_status():
    """Get bug counts by status"""
    statuses = ['pending', 'open', 'in_progress', 'resolved', 'closed']
    stats = {}
    
    for status in statuses:
        stats[status] = Bug.query.filter_by(status=status).count()
    
    return jsonify(stats)

@bp.route('/stats/bugs-by-severity', methods=['GET'])
def bugs_by_severity():
    """Get bug counts by severity"""
    severities = ['low', 'medium', 'high', 'critical']
    stats = {}
    
    for severity in severities:
        stats[severity] = Bug.query.filter_by(severity=severity).count()
    
    return jsonify(stats)

@bp.route('/stats/dashboard', methods=['GET'])
def dashboard_stats():
    """Get dashboard statistics"""
    return jsonify({
        'total_bugs': Bug.query.count(),
        'open_bugs': Bug.query.filter_by(status='open').count(),
        'in_progress': Bug.query.filter_by(status='in_progress').count(),
        'resolved': Bug.query.filter_by(status='resolved').count(),
        'critical_bugs': Bug.query.filter_by(severity='critical').count(),
        'total_users': User.query.count(),
        'total_developers': User.query.filter_by(role='developer').count()
    })

# =========== DEVELOPER ENDPOINTS ===========

@bp.route('/developer/<int:developer_id>/bugs', methods=['GET'])
def get_developer_bugs(developer_id):
    """Get all bugs assigned to a developer"""
    developer = User.query.get_or_404(developer_id)
    
    if developer.role not in ['developer', 'admin']:
        return jsonify({'error': 'User is not a developer'}), 403
    
    # Get status filter if provided
    status = request.args.get('status')
    query = Bug.query.filter_by(assigned_to=developer_id)
    
    if status:
        query = query.filter_by(status=status)
    else:
        query = query.filter(Bug.status != 'pending')
    
    bugs = query.order_by(Bug.created_at.desc()).all()
    return jsonify([bug.to_dict(include_attachments=True) for bug in bugs]), 200

@bp.route('/developer/<int:developer_id>/dashboard', methods=['GET'])
def get_developer_dashboard(developer_id):
    """Get developer dashboard statistics"""
    developer = User.query.get_or_404(developer_id)
    
    if developer.role not in ['developer', 'admin']:
        return jsonify({'error': 'User is not a developer'}), 403
    
    assigned_bugs = Bug.query.filter_by(assigned_to=developer_id).filter(Bug.status != 'pending')
    
    return jsonify({
        'developer_id': developer.id,
        'developer_email': developer.email,
        'total_assigned': assigned_bugs.count(),
        'open_bugs': assigned_bugs.filter_by(status='open').count(),
        'in_progress': assigned_bugs.filter_by(status='in_progress').count(),
        'resolved': assigned_bugs.filter_by(status='resolved').count(),
        'critical_bugs': assigned_bugs.filter_by(severity='critical').count(),
        'high_severity': assigned_bugs.filter_by(severity='high').count()
    }), 200

@bp.route('/bugs/<int:bug_id>/attachments', methods=['GET'])
def get_bug_attachments(bug_id):
    """Get all attachments (screenshots) for a bug"""
    bug = Bug.query.get_or_404(bug_id)
    attachments = Attachment.query.filter_by(bug_id=bug_id).order_by(Attachment.uploaded_at.desc()).all()
    return jsonify([attachment.to_dict() for attachment in attachments]), 200

@bp.route('/bugs/<int:bug_id>/attachments', methods=['POST'])
def upload_attachment(bug_id):
    """Upload an attachment (screenshot) to a bug"""
    bug = Bug.query.get_or_404(bug_id)
    uploaded_file = request.files.get('file')

    if uploaded_file:
        safe_name = secure_filename(uploaded_file.filename or '')
        if not safe_name:
            return jsonify({'error': 'File is required'}), 400

        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid4().hex}{Path(safe_name).suffix.lower()}"
        saved_path = UPLOADS_DIR / stored_name
        uploaded_file.save(saved_path)

        attachment = Attachment(
            bug_id=bug_id,
            file_name=safe_name,
            file_url=f"/uploads/{stored_name}",
            file_type=uploaded_file.mimetype or 'unknown',
            file_size=saved_path.stat().st_size,
            uploaded_by=parse_int_id(request.form.get('uploaded_by')) or 1
        )
    else:
        data = request.get_json()

        if not data or not data.get('file_name') or not data.get('file_url'):
            return jsonify({'error': 'File name and URL are required'}), 400

        attachment = Attachment(
            bug_id=bug_id,
            file_name=data.get('file_name'),
            file_url=data.get('file_url'),
            file_type=data.get('file_type', 'unknown'),
            file_size=data.get('file_size', 0),
            uploaded_by=parse_int_id(data.get('uploaded_by')) or 1
        )

    db.session.add(attachment)
    db.session.commit()

    return jsonify(attachment.to_dict()), 201

@bp.route('/attachments/<int:attachment_id>', methods=['GET'])
def get_attachment(attachment_id):
    """Get a specific attachment"""
    attachment = Attachment.query.get_or_404(attachment_id)
    return jsonify(attachment.to_dict()), 200

@bp.route('/attachments/<int:attachment_id>', methods=['DELETE'])
def delete_attachment(attachment_id):
    """Delete an attachment"""
    attachment = Attachment.query.get_or_404(attachment_id)
    db.session.delete(attachment)
    db.session.commit()
    return '', 204

@bp.route('/bugs/<int:bug_id>/resolve', methods=['POST'])
def resolve_bug(bug_id):
    """Resolve a bug (mark as resolved)"""
    bug = Bug.query.get_or_404(bug_id)
    data = request.get_json()
    
    developer_id = parse_int_id(data.get('developer_id'))
    if not developer_id:
        return jsonify({'error': 'Developer ID is required'}), 400
    
    developer = User.query.get(developer_id)
    if not developer or developer.role not in ['developer', 'admin']:
        return jsonify({'error': 'User is not a developer'}), 403
    
    # Check if bug is assigned to this developer or unassigned
    if bug.assigned_to is not None and bug.assigned_to != developer_id:
        return jsonify({'error': 'Bug is not assigned to this developer'}), 403
    
    old_status = bug.status
    bug.status = 'resolved'
    bug.resolved_at = datetime.utcnow()
    bug.updated_at = datetime.utcnow()
    
    # Track status change
    status_change = StatusHistory(
        bug_id=bug_id,
        old_status=old_status,
        new_status='resolved',
        changed_by=developer_id,
        change_reason=data.get('resolution_notes', '')
    )
    
    db.session.add(status_change)
    db.session.commit()
    
    return jsonify({
        'message': 'Bug resolved successfully',
        'bug': bug.to_dict()
    }), 200

@bp.route('/bugs/<int:bug_id>/update-progress', methods=['POST'])
def update_bug_progress(bug_id):
    """Update bug status to in_progress"""
    bug = Bug.query.get_or_404(bug_id)
    data = request.get_json()
    
    developer_id = parse_int_id(data.get('developer_id'))
    if not developer_id:
        return jsonify({'error': 'Developer ID is required'}), 400
    
    developer = User.query.get(developer_id)
    if not developer or developer.role not in ['developer', 'admin']:
        return jsonify({'error': 'User is not a developer'}), 403
    
    # Check if bug is assigned to this developer or unassigned
    if bug.assigned_to is not None and bug.assigned_to != developer_id:
        return jsonify({'error': 'Bug is not assigned to this developer'}), 403
    
    old_status = bug.status
    bug.status = 'in_progress'
    bug.updated_at = datetime.utcnow()
    
    # Track status change
    status_change = StatusHistory(
        bug_id=bug_id,
        old_status=old_status,
        new_status='in_progress',
        changed_by=developer_id,
        change_reason=data.get('notes', '')
    )
    
    db.session.add(status_change)
    db.session.commit()
    
    return jsonify({
        'message': 'Bug status updated',
        'bug': bug.to_dict()
    }), 200

@bp.route('/bugs/<int:bug_id>/add-developer-comment', methods=['POST'])
def add_developer_comment(bug_id):
    """Add a comment from developer (can be internal)"""
    bug = Bug.query.get_or_404(bug_id)
    data = request.get_json()
    
    if not data or not data.get('comment'):
        return jsonify({'error': 'Comment content required'}), 400
    
    developer_id = parse_int_id(data.get('developer_id'))
    if not developer_id:
        return jsonify({'error': 'Developer ID is required'}), 400
    
    developer = User.query.get(developer_id)
    if not developer or developer.role not in ['developer', 'admin']:
        return jsonify({'error': 'User is not a developer'}), 403
    
    # Check if bug is assigned to this developer
    if bug.assigned_to != developer_id:
        return jsonify({'error': 'Bug is not assigned to this developer'}), 403
    
    comment = Comment(
        comment=data['comment'],
        bug_id=bug_id,
        user_id=developer_id,
        is_internal=data.get('is_internal', False)
    )
    
    db.session.add(comment)
    db.session.commit()
    
    return jsonify(comment.to_dict()), 201
