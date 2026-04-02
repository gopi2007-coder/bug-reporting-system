# Database Setup

## PostgreSQL with Docker Compose (Recommended)

### Prerequisites
- Docker Desktop installed and running

### Quick Start

1. **Copy the example env file:**
   ```powershell
   Copy-Item .env.example .env
   ```

2. **Start PostgreSQL:**
   ```powershell
   docker-compose up -d
   ```

3. **Verify it's running:**
   ```powershell
   docker-compose ps
   ```

4. **Create a `.env` file in the project root** with:
   ```
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/bug_reporting
   JWT_SECRET_KEY=your-secret-key-here
   ```

5. **Run the setup script** from project root:
   ```powershell
   cd ..
   venv\Scripts\python.exe setup_test_data.py
   ```

### Stop the Database
```powershell
docker-compose down
```

### Reset the Database
```powershell
docker-compose down -v
docker-compose up -d
```

## PostgreSQL Manual Installation

If you prefer to install PostgreSQL locally on Windows:

1. Download from https://www.postgresql.org/download/windows/
2. Install with password: `postgres` (or your choice)
3. Add to `.env`:
   ```
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/bug_reporting
   ```
4. Create the database:
   ```sql
   CREATE DATABASE bug_reporting;
   ```
5. Run setup script

## Configuration

Database connection is configured via `DATABASE_URL` environment variable.

Default (SQLite): `sqlite:///bug_reporting.db`
PostgreSQL: `postgresql://user:password@host:port/database`
