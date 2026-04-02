#!/usr/bin/env python
"""Setup PostgreSQL database for bug reporting system"""

import sys
import os
import subprocess

# Add backend to path
backend_path = os.path.join(os.path.dirname(__file__), 'backend')
sys.path.insert(0, backend_path)

def setup_postgres():
    """Setup PostgreSQL database"""
    
    from app import create_app
    from models import db, User, Bug
    
    app = create_app('development')
    
    with app.app_context():
        print("Creating database tables...")
        db.create_all()
        
        # Check if data already exists
        existing_user = User.query.first()
        if existing_user:
            print("✅ Database already contains data. Skipping test data creation.")
            return
        
        print("Adding test data...")
        
        # Create test users
        test_user = User(
            email='user@test.com',
            role='user'
        )
        test_user.set_password('password123')
        
        developer = User(
            email='developer@test.com',
            role='developer'
        )
        developer.set_password('password123')
        
        admin = User(
            email='admin@test.com',
            role='admin'
        )
        admin.set_password('admin123')
        
        db.session.add(test_user)
        db.session.add(developer)
        db.session.add(admin)
        db.session.commit()
        
        # Create sample bugs
        bug1 = Bug(
            title='Login button not responding',
            description='The login button on the homepage does not respond when clicked',
            severity='high',
            priority='high',
            created_by=test_user.id
        )
        
        bug2 = Bug(
            title='Typo in dashboard title',
            description='The word "Dasboard" is misspelled in the header',
            severity='low',
            priority='low',
            created_by=test_user.id,
            assigned_to=developer.id,
            status='in_progress'
        )
        
        db.session.add(bug1)
        db.session.add(bug2)
        db.session.commit()
        
        print("✅ PostgreSQL database setup successfully!")
        print("\nTest Users Created:")
        print("  Regular User: user@test.com / password123")
        print("  Developer: developer@test.com / password123")
        print("  Admin: admin@test.com / admin123")
        print("\nYou can now login and test the bug reporting system.")

if __name__ == '__main__':
    setup_postgres()
