from flask import Flask, jsonify, request, send_from_directory, render_template_string
from flask_cors import CORS
from config import config
from models import db, User, Bug, Comment, StatusHistory
from datetime import datetime
import os
from pathlib import Path

def create_app(config_name='development'):
    """Application factory"""
    # Get the parent directory of backend (where frontend is located)
    BASE_DIR = Path(__file__).parent.parent
    FRONTEND_DIR = BASE_DIR / 'frontend'
    
    app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path='')
    
    # Load configuration
    app.config.from_object(config[config_name])
    
    # Initialize extensions
    db.init_app(app)
    CORS(app)
    
    # Create tables
    with app.app_context():
        db.create_all()
    
    # Register blueprints
    from routes import bp
    from routes.auth_bp import auth_bp
    app.register_blueprint(bp)
    app.register_blueprint(auth_bp)
    
    # ===== SERVE FRONTEND FILES =====
    
    @app.route('/', methods=['GET'])
    def index():
        """Serve login page as home"""
        return send_from_directory(str(FRONTEND_DIR), 'login.html')
    
    @app.route('/dashboard', methods=['GET'])
    def dashboard():
        """Serve dashboard"""
        return send_from_directory(str(FRONTEND_DIR), 'index.html')
    
    @app.route('/<path:filename>', methods=['GET'])
    def serve_static(filename):
        """Serve static files (html, js, css)"""
        file_path = FRONTEND_DIR / filename
        if file_path.exists():
            return send_from_directory(str(FRONTEND_DIR), filename)
        # If file not found, return 404
        return jsonify({'error': 'File not found'}), 404
    
    # Error handlers
    @app.errorhandler(404)
    def not_found(error):
        # Check if it's an API call
        if request.path.startswith('/api'):
            return jsonify({'error': 'Resource not found'}), 404
        # Otherwise serve index for frontend routing
        return send_from_directory(str(FRONTEND_DIR), 'index.html'), 200
    
    @app.errorhandler(500)
    def server_error(error):
        return jsonify({'error': 'Internal server error'}), 500
    
    @app.errorhandler(400)
    def bad_request(error):
        return jsonify({'error': 'Bad request'}), 400
    
    # Health check endpoint
    @app.route('/api/health', methods=['GET'])
    def health_check():
        return jsonify({'status': 'healthy', 'timestamp': datetime.utcnow().isoformat()})
    
    return app

if __name__ == '__main__':
    app = create_app(os.getenv('FLASK_ENV', 'development'))
    app.run(debug=True, host='0.0.0.0', port=5000, use_reloader=False, use_debugger=False)
