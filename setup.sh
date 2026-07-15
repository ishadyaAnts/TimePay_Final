#!/bin/bash

echo "🚀 Setting up HRMS Application..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js v14 or higher."
    exit 1
fi

# Check if MySQL is installed
if ! command -v mysql &> /dev/null; then
    echo "⚠️  MySQL is not found. Please make sure MySQL is installed and running."
fi

echo "📦 Installing root dependencies..."
npm install

echo "📦 Installing backend dependencies..."
cd backend
npm install
cd ..

echo "📦 Installing frontend dependencies..."
cd frontend
npm install
cd ..

# Create environment files if they don't exist
if [ ! -f "backend/.env" ]; then
    echo "📝 Creating backend .env file..."
    cat > backend/.env << EOL
PORT=5001
NODE_ENV=development
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=timepay
JWT_SECRET=your_jwt_secret_key_here_change_in_production
JWT_EXPIRE=7d
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_email_password
EMAIL_FROM=noreply@timepay.com
CLIENT_URL=http://localhost:3000
EOL
    echo "⚠️  Please update the backend/.env file with your actual MySQL password and email settings"
fi

if [ ! -f "frontend/.env" ]; then
    echo "📝 Creating frontend .env file..."
    cat > frontend/.env << EOL
REACT_APP_API_URL=http://localhost:5001/api
EOL
fi

echo "✅ Setup completed successfully!"
echo ""
echo "📋 Next steps:"
echo "1. Update backend/.env with your MySQL password and email settings"
echo "2. Create the MySQL database: mysql -u root -p -e 'CREATE DATABASE timepay;'"
echo "3. Run the schema script: mysql -u root -p timepay < backend/database/schema.sql"
echo "4. Run 'npm start' to start both backend and frontend"
echo ""
echo "🌐 Application URLs:"
echo "   Frontend: http://localhost:3000"
echo "   Backend API: http://localhost:5001"
echo ""
echo "👥 Demo accounts (seeded on server start):"
echo "   Admin: admin@timepay.com / admin123"
echo "   HR Manager: hrmanager@timepay.com / hr123"
echo "   Employee: employee@timepay.com / emp123"