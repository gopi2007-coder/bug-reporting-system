// Authentication API utility
class AuthAPI {
    constructor(baseURL = '/api') {
        this.baseURL = baseURL;
    }

    async request(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        // Add auth token if available
        const token = localStorage.getItem('authToken');
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            const response = await fetch(url, {
                ...options,
                headers
            });

            // Only redirect on 401 Unauthorized (token expired)
            if (response.status === 401) {
                console.warn('⚠️ Token expired, clearing auth');
                localStorage.removeItem('authToken');
                localStorage.removeItem('userEmail');
                localStorage.removeItem('userRole');
                localStorage.removeItem('userId');
                // Don't redirect here - let the component handle it
                return null;
            }

            return response;
        } catch (error) {
            console.error('❌ Request failed:', error);
            throw error;
        }
    }

    // Auth endpoints
    async login(email, password) {
        const response = await this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });
        return response.json();
    }

    async register(email, password) {
        const response = await this.request('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });
        return response.json();
    }

    async verify2FA(sessionToken, secretKey) {
        const response = await this.request('/auth/verify-2fa', {
            method: 'POST',
            body: JSON.stringify({ 
                session_token: sessionToken, 
                secret_key: secretKey 
            })
        });
        return response.json();
    }

    async verifyToken() {
        const response = await this.request('/auth/verify-token', {
            method: 'POST'
        });
        if (!response) return null;
        return response.json();
    }

    async getProfile() {
        const response = await this.request('/auth/profile', {
            method: 'GET'
        });
        if (!response) return null;
        return response.json();
    }

    async logout() {
        const response = await this.request('/auth/logout', {
            method: 'POST'
        });
        if (!response) return null;
        return response.json();
    }

    async enable2FA() {
        const response = await this.request('/auth/enable-2fa', {
            method: 'POST'
        });
        if (!response) return null;
        return response.json();
    }

    async disable2FA() {
        const response = await this.request('/auth/disable-2fa', {
            method: 'POST'
        });
        if (!response) return null;
        return response.json();
    }

    // Check if user is authenticated
    isAuthenticated() {
        return !!localStorage.getItem('authToken');
    }

    // Get current user info
    getCurrentUser() {
        return {
            id: localStorage.getItem('userId'),
            email: localStorage.getItem('userEmail'),
            role: localStorage.getItem('userRole')
        };
    }

    // Check if user is admin
    isAdmin() {
        return localStorage.getItem('userRole') === 'admin';
    }

    // Logout
    async logout() {
        await this.request('/auth/logout', { method: 'POST' });
        localStorage.removeItem('authToken');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userId');
        window.location.href = 'login.html';
    }
}

// Create global instance
const authAPI = new AuthAPI();

// Middleware: Check authentication on page load
async function checkAuthentication() {
    const token = localStorage.getItem('authToken');
    const userEmail = localStorage.getItem('userEmail');
    
    // If no token or email in storage, redirect to login
    if (!token || !userEmail) {
        console.log('❌ No auth token found, redirecting to login');
        window.location.href = 'login.html';
        return false;
    }
    
    // Token exists, assume authenticated for now
    // Verification will happen on API calls
    console.log('✅ Authentication detected');
    return true;
}
