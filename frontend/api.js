// API Configuration
const API_BASE_URL = '/api';

// API Helper Functions
const api = {
    // Make request helper
    async request(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        const token = localStorage.getItem('authToken');
        const config = {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            },
            ...options
        };

        // Add authorization token if available
        if (token) {
            config.headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            console.log(`🌐 API Request: ${config.method} ${endpoint}`);
            const response = await fetch(url, config);
            
            const responseText = await response.text();
            console.log(`📊 Response Status: ${response.status} for ${endpoint}`);
            
            if (!response.ok) {
                console.error(`HTTP error! status: ${response.status}`, responseText);
                throw new Error(`HTTP ${response.status}: ${responseText}`);
            }
            
            try {
                const jsonData = JSON.parse(responseText);
                console.log(`✅ API Response OK:`, jsonData);
                return jsonData;
            } catch (e) {
                console.log(`⚠️ Response is not JSON, returning as text`);
                return responseText;
            }
        } catch (error) {
            console.error('❌ API Error:', error);
            throw error;
        }
    },

    // Users
    getUsers() {
        return this.request('/users');
    },

    createUser(data) {
        return this.request('/users', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    getUser(id) {
        return this.request(`/users/${id}`);
    },

    updateUser(id, data) {
        return this.request(`/users/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    },

    deleteUser(id) {
        return this.request(`/users/${id}`, {
            method: 'DELETE'
        });
    },

    // Bugs
    getBugs(filters = {}) {
        let query = '';
        if (filters.status) query += `status=${filters.status}&`;
        if (filters.severity) query += `severity=${filters.severity}&`;
        if (filters.priority) query += `priority=${filters.priority}&`;
        if (filters.created_by) query += `created_by=${filters.created_by}&`;
        if (filters.assigned_to) query += `assigned_to=${filters.assigned_to}&`;

        return this.request(`/bugs?${query}`);
    },

    createBug(data) {
        return this.request('/bugs', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    getBug(id) {
        return this.request(`/bugs/${id}`);
    },

    updateBug(id, data) {
        return this.request(`/bugs/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    },

    deleteBug(id) {
        return this.request(`/bugs/${id}`, {
            method: 'DELETE'
        });
    },

    assignBug(id, developerid) {
        return this.request(`/bugs/${id}/assign`, {
            method: 'POST',
            body: JSON.stringify({ assigned_to: developerid })
        });
    },

    // Comments
    getBugComments(bugId) {
        return this.request(`/bugs/${bugId}/comments`);
    },

    addComment(bugId, comment, userId = 1, isInternal = false) {
        return this.request(`/bugs/${bugId}/comments`, {
            method: 'POST',
            body: JSON.stringify({
                comment: comment,
                user_id: userId,
                is_internal: isInternal
            })
        });
    },

    updateComment(id, data) {
        return this.request(`/comments/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    },

    deleteComment(id) {
        return this.request(`/comments/${id}`, {
            method: 'DELETE'
        });
    },

    // Status History
    getStatusHistory(bugId) {
        return this.request(`/bugs/${bugId}/status-history`);
    },

    // Statistics
    getBugsByStatus() {
        return this.request('/stats/bugs-by-status');
    },

    getBugsBySeverity() {
        return this.request('/stats/bugs-by-severity');
    },

    getDashboardStats() {
        return this.request('/stats/dashboard');
    }
};
