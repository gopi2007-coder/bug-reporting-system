from flask import Blueprint, jsonify, request
from models import db, User, Bug, Comment, StatusHistory
from datetime import datetime
from sqlalchemy import or_

api_bp = Blueprint('api', __name__, url_prefix='/api')

# =========== USER ENDPOINTS ===========

@api_bp.route('/users', methods=['GET'])
def get_users():
    """Get all users"""
    users = User.query.all()
    return jsonify([user.to_dict() for user in users])

@api_bp.route('/users', methods=['POST'])
def create_user():
    """Create a new user"""
    data = request.get_json()
    
    if not data or not data.get('email'):
        return jsonify({'error': 'Email is required'}), 400
    
    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Email already exists'}), 400
    
    user = User(
        email=data['email'],
        password_hash=data.get('password', 'default_password'),
        role=data.get('role', 'user'),
        status=data.get('status', 'active')
    )
    
    db.session.add(user)
    db.session.commit()
    
    return jsonify(user.to_dict()), 201

@api_bp.route('/users/<int:user_id>', methods=['GET'])
def get_user(user_id):
    """Get a specific user"""
    user = User.query.get_or_404(user_id)
    return jsonify(user.to_dict())

@api_bp.route('/users/<int:user_id>', methods=['PUT'])
def update_user(user_id):
    """Update a user"""
    user = User.query.get_or_404(user_id)
    data = request.get_json()
    
    if 'role' in data:
        user.role = data['role']
    if 'status' in data:
        user.status = data['status']
    
    user.updated_at = datetime.utcnow()
    
    db.session.commit()
    return jsonify(user.to_dict())

@api_bp.route('/users/<int:user_id>', methods=['DELETE'])
def delete_user(user_id):
    """Delete a user"""
    user = User.query.get_or_404(user_id)
    db.session.delete(user)
    db.session.commit()
    return '', 204

# =========== BUG ENDPOINTS ===========

@api_bp.route('/bugs', methods=['GET'])
def get_bugs():
    """Get all bugs with optional filtering"""
    status = request.args.get('status')
    severity = request.args.get('severity')
    priority = request.args.get('priority')
    created_by = request.args.get('created_by')
    reporter_id = request.args.get('reporter_id')
    assigned_to = request.args.get('assigned_to')
    
    query = Bug.query
    
    if status:
        query = query.filter_by(status=status)
    if severity:
        query = query.filter_by(severity=severity)
    if priority:
        query = query.filter_by(priority=priority)
    if created_by:
        query = query.filter_by(created_by=created_by)
    if reporter_id:
        query = query.filter_by(reporter_id=reporter_id)
    if assigned_to:
        query = query.filter_by(assigned_to=assigned_to)
    
    bugs = query.order_by(Bug.created_at.desc()).all()
    return jsonify([bug.to_dict() for bug in bugs])

@api_bp.route('/bugs', methods=['POST'])
def create_bug():
    """Create a new bug report"""
    data = request.get_json()
    
    if not data or not data.get('title') or not data.get('description'):
        return jsonify({'error': 'Missing required fields'}), 400
    
    bug = Bug(
        title=data['title'],
        description=data['description'],
        severity=data.get('severity', 'medium'),
        priority=data.get('priority', 'medium'),
        created_by=data.get('created_by', 1),
        due_date=data.get('due_date'),
        status='open'
    )
    
    db.session.add(bug)
    db.session.commit()
    
    return jsonify(bug.to_dict()), 201

@api_bp.route('/bugs/<int:bug_id>', methods=['GET'])
def get_bug(bug_id):
    """Get a specific bug with comments"""
    bug = Bug.query.get_or_404(bug_id)
    return jsonify(bug.to_dict(include_comments=True))

@api_bp.route('/bugs/<int:bug_id>', methods=['PUT'])
def update_bug(bug_id):
    """Update a bug"""
    bug = Bug.query.get_or_404(bug_id)
    data = request.get_json()
    
    bug.priority = data.get('priority', bug.priority)
    bug.assigned_to = data.get('assigned_to', bug.assigned_to)
    if 'due_date' in data:
        bug.due_date = data['due_date']
    bug.updated_at = datetime.utcnow()
    
    # Update status and track history
    old_status = bug.status
    if 'status' in data and data['status'] != old_status:
        bug.status = data['status']
        
        # Create status history record
        status_change = StatusHistory(
            bug_id=bug_id,
            old_status=old_status,
            new_status=data['status'],
            changed_by=data.get('changed_by', 1),
            change_reason=data.get('change_reason', '')
        )
        db.session.add(status_change)
    
    db.session.commit()
    return jsonify(bug.to_dict())

@api_bp.route('/bugs/<int:bug_id>', methods=['DELETE'])
def delete_bug(bug_id):
    """Delete a bug"""
    bug = Bug.query.get_or_404(bug_id)
    db.session.delete(bug)
    db.session.commit()
    return '', 204

@api_bp.route('/bugs/<int:bug_id>/assign', methods=['POST'])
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

@api_bp.route('/bugs/<int:bug_id>/comments', methods=['GET'])
def get_bug_comments(bug_id):
    """Get all comments for a bug"""
    bug = Bug.query.get_or_404(bug_id)
    comments = Comment.query.filter_by(bug_id=bug_id).order_by(Comment.created_at).all()
    return jsonify([comment.to_dict() for comment in comments])

@api_bp.route('/bugs/<int:bug_id>/comments', methods=['POST'])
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

@api_bp.route('/comments/<int:comment_id>', methods=['PUT'])
def update_comment(comment_id):
    """Update a comment"""
    comment = Comment.query.get_or_404(comment_id)
    data = request.get_json()
    
    if 'comment' in data:
        comment.comment = data['comment']
    if 'is_internal' in data:
        comment.is_internal = data['is_internal']
    
    comment.updated_at = datetime.utcnow()
    
    db.session.commit()
    return jsonify(comment.to_dict())

@api_bp.route('/comments/<int:comment_id>', methods=['DELETE'])
def delete_comment(comment_id):
    """Delete a comment"""
    comment = Comment.query.get_or_404(comment_id)
    db.session.delete(comment)
    db.session.commit()
    return '', 204

# =========== STATUS HISTORY ENDPOINTS ===========

@api_bp.route('/bugs/<int:bug_id>/status-history', methods=['GET'])
def get_status_history(bug_id):
    """Get status history for a bug"""
    bug = Bug.query.get_or_404(bug_id)
    history = StatusHistory.query.filter_by(bug_id=bug_id).order_by(StatusHistory.changed_at).all()
    return jsonify([record.to_dict() for record in history])

# =========== STATISTICS ENDPOINTS ===========

@api_bp.route('/stats/bugs-by-status', methods=['GET'])
def bugs_by_status():
    """Get bug counts by status"""
    statuses = ['open', 'in_progress', 'resolved', 'closed']
    stats = {}
    
    for status in statuses:
        stats[status] = Bug.query.filter_by(status=status).count()
    
    return jsonify(stats)

@api_bp.route('/stats/bugs-by-severity', methods=['GET'])
def bugs_by_severity():
    """Get bug counts by severity"""
    severities = ['low', 'medium', 'high', 'critical']
    stats = {}
    
    for severity in severities:
        stats[severity] = Bug.query.filter_by(severity=severity).count()
    
    return jsonify(stats)

@api_bp.route('/stats/dashboard', methods=['GET'])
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
