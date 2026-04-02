// Application State
let currentBugId = null;
let allBugs = [];
let allUsers = [];

// Initialize app
document.addEventListener('DOMContentLoaded', async () => {
    // Check authentication
    const isAuthenticated = await checkAuthentication();
    if (!isAuthenticated) return;

    // Display user info and set UI theme
    displayUserInfo();
    applyUserInterfaceTheme();
    
    // Ensure bug modal is closed
    document.getElementById('bug-modal').classList.add('hidden');
    
    showSection('dashboard');
    loadDashboard();
    setupEventListeners();
});

// Display User Info in Navbar
function displayUserInfo() {
    const user = authAPI.getCurrentUser();
    const userDisplay = document.getElementById('userDisplay');
    const roleIndicator = document.getElementById('roleIndicator');
    let roleLabel = '👤';
    
    if (user.role === 'admin') {
        roleLabel = '👨‍💼';
    } else if (user.role === 'developer') {
        roleLabel = '👨‍💻';
    }
    
    userDisplay.textContent = `${roleLabel} ${user.email}`;
    
    // Show role badge
    if (user.role === 'admin') {
        roleIndicator.textContent = '⭐ ADMIN';
        roleIndicator.className = 'role-badge admin-badge';
    } else if (user.role === 'developer') {
        roleIndicator.textContent = '👨‍💻 DEVELOPER';
        roleIndicator.className = 'role-badge developer-badge';
    } else {
        roleIndicator.textContent = '👤 USER';
        roleIndicator.className = 'role-badge';
    }
}

// Apply different UI theme based on user role
function applyUserInterfaceTheme() {
    const user = authAPI.getCurrentUser();
    const navbar = document.getElementById('navbar');
    const twoFALink = document.getElementById('twoFALink');
    const adminOnlyElements = document.querySelectorAll('.admin-only');
    const developerOnlyElements = document.querySelectorAll('.developer-only');
    const userOnlyElements = document.querySelectorAll('.user-only');
    const userAdminElements = document.querySelectorAll('.user-admin-only');
    
    if (user.role === 'admin') {
        // Admin theme - change navbar to red
        navbar.classList.add('admin-navbar');
        
        // Show admin-only elements and links
        adminOnlyElements.forEach(el => {
            el.classList.remove('hidden');
        });
        
        // Show user-admin elements (bugs section for admins)
        userAdminElements.forEach(el => {
            el.classList.remove('hidden');
        });
        
        // Load admin statistics
        loadAdminStatistics();
    } else if (user.role === 'developer') {
        // Developer theme
        navbar.classList.add('developer-navbar');
        
        // Show developer-only elements
        developerOnlyElements.forEach(el => {
            el.classList.remove('hidden');
        });
        
        // Hide user-only elements for developers
        userOnlyElements.forEach(el => {
            el.classList.add('hidden');
        });
        
        // Load developer dashboard on init
        loadDeveloperDashboard();
    } else {
        // Regular user theme - keep purple
        navbar.classList.remove('admin-navbar');
        navbar.classList.remove('developer-navbar');
        
        // Hide admin and developer elements
        adminOnlyElements.forEach(el => {
            el.classList.add('hidden');
        });
        
        developerOnlyElements.forEach(el => {
            el.classList.add('hidden');
        });
        
        // Show user-only elements for regular users
        userOnlyElements.forEach(el => {
            el.classList.remove('hidden');
        });
        
        if (twoFALink) {
            twoFALink.classList.add('hidden');
        }
    }
}

// User Menu Functions
function toggleUserMenu() {
    const menu = document.getElementById('userMenu');
    menu.classList.toggle('hidden');
}

// Close menu when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav-user')) {
        document.getElementById('userMenu').classList.add('hidden');
    }
});

// Show Profile
async function showProfile() {
    const user = authAPI.getCurrentUser();
    alert(`User Profile\n\nEmail: ${user.email}\nRole: ${user.role}\nID: ${user.id}`);
}

// Logout Handler
async function handleLogout() {
    if (confirm('Are you sure you want to logout?')) {
        await authAPI.logout();
    }
}

// Setup Event Listeners
function setupEventListeners() {
    console.log('🔧 Setting up event listeners...');
    
    // Report form submission
    const reportForm = document.getElementById('report-form');
    if (reportForm) {
        console.log('✅ Report form found, attaching submit listener');
        reportForm.addEventListener('submit', (e) => {
            console.log('📝 Form submit event triggered');
            handleReportSubmit(e);
        });
    } else {
        console.error('❌ Report form NOT found in DOM');
        console.log('Available form IDs:', Array.from(document.querySelectorAll('form')).map(f => f.id));
    }
    
    // Search and filter listeners
    const searchBugs = document.getElementById('search-bugs');
    if (searchBugs) {
        searchBugs.addEventListener('input', filterBugs);
    }
    
    const filterStatus = document.getElementById('filter-status');
    if (filterStatus) {
        filterStatus.addEventListener('change', filterBugs);
    }
    
    const filterSeverity = document.getElementById('filter-severity');
    if (filterSeverity) {
        filterSeverity.addEventListener('change', filterBugs);
    }
    
    // My Bugs filters
    const searchMyBugs = document.getElementById('search-my-bugs');
    if (searchMyBugs) {
        searchMyBugs.addEventListener('input', filterMyBugs);
    }
    
    const filterMyBugsStatus = document.getElementById('filter-my-bugs-status');
    if (filterMyBugsStatus) {
        filterMyBugsStatus.addEventListener('change', filterMyBugs);
    }
    
    const filterMyBugsSeverity = document.getElementById('filter-my-bugs-severity');
    if (filterMyBugsSeverity) {
        filterMyBugsSeverity.addEventListener('change', filterMyBugs);
    }
    
    console.log('✅ Event listeners setup complete');
}

// Section Management
function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll('.section').forEach(section => {
        section.classList.add('hidden');
    });

    // Show selected section
    document.getElementById(sectionId).classList.remove('hidden');

    // Load section data
    switch (sectionId) {
        case 'dashboard':
            loadDashboard();
            break;
        case 'bugs':
            loadBugs();
            break;
        case 'my-bugs':
            loadMyBugs();
            break;
        case 'users':
            loadUsers();
            break;
        case 'admin-tools':
            loadAdminStatistics();
            break;
    }
}

// Dashboard Section
async function loadDashboard() {
    try {
        console.log('📊 Loading dashboard stats...');
        const user = authAPI.getCurrentUser();
        let stats;
        let statusStats;
        let severityStats;

        if (user.role === 'developer') {
            const response = await fetch(`/api/developer/${user.id}/dashboard`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                }
            });
            const developerStats = await response.json();

            if (!response.ok) {
                throw new Error(developerStats.error || 'Error loading developer dashboard');
            }

            configureMainDashboardForDeveloper();
            document.getElementById('total-bugs').textContent = developerStats.total_assigned || 0;
            return;
        }

        configureMainDashboardDefault();

        if (user.role === 'user') {
            const bugs = await api.getBugs();
            const currentUserId = parseInt(user.id, 10);
            const userBugs = bugs.filter(bug => parseInt(bug.created_by?.id, 10) === currentUserId);
            const dashboardData = buildDashboardDataFromBugs(userBugs);

            stats = dashboardData.stats;
            statusStats = dashboardData.statusStats;
            severityStats = dashboardData.severityStats;
        } else {
            stats = await api.getDashboardStats();
            statusStats = await api.getBugsByStatus();
            severityStats = await api.getBugsBySeverity();
        }

        console.log('📊 Dashboard stats:', stats);
        console.log('📊 Status stats:', statusStats);
        console.log('📊 Severity stats:', severityStats);

        // Update stat cards
        document.getElementById('total-bugs').textContent = stats.total_bugs;
        document.getElementById('open-bugs').textContent = stats.open_bugs;
        document.getElementById('in-progress-bugs').textContent = stats.in_progress;
        document.getElementById('resolved-bugs').textContent = stats.resolved;
        document.getElementById('critical-bugs').textContent = stats.critical_bugs;

        // Render charts
        renderStatusChart(statusStats);
        renderSeverityChart(severityStats);
    } catch (error) {
        console.error('❌ Error loading dashboard:', error);
        showNotification('Error loading dashboard: ' + error.message, 'error');
    }
}

function configureMainDashboardForDeveloper() {
    const statCards = document.querySelectorAll('#dashboard .stat-card');
    const charts = document.querySelector('#dashboard .charts');

    statCards.forEach((card, index) => {
        card.classList.toggle('hidden', index !== 0);
    });

    const totalTitle = statCards[0]?.querySelector('h3');
    if (totalTitle) {
        totalTitle.textContent = 'Total Assigned Bugs';
    }

    if (charts) {
        charts.classList.add('hidden');
    }
}

function configureMainDashboardDefault() {
    const statCards = document.querySelectorAll('#dashboard .stat-card');
    const charts = document.querySelector('#dashboard .charts');
    const titles = ['Total Bugs', 'Open Bugs', 'In Progress', 'Resolved', 'Critical Bugs'];

    statCards.forEach((card, index) => {
        card.classList.remove('hidden');
        const title = card.querySelector('h3');
        if (title && titles[index]) {
            title.textContent = titles[index];
        }
    });

    if (charts) {
        charts.classList.remove('hidden');
    }
}

function buildDashboardDataFromBugs(bugs) {
    const statusStats = buildBugStatsByField(bugs, 'status', ['pending', 'open', 'in_progress', 'resolved', 'closed']);
    const severityStats = buildBugStatsByField(bugs, 'severity', ['low', 'medium', 'high', 'critical']);

    return {
        stats: {
            total_bugs: bugs.length,
            open_bugs: statusStats.open,
            in_progress: statusStats.in_progress,
            resolved: statusStats.resolved,
            critical_bugs: severityStats.critical
        },
        statusStats,
        severityStats
    };
}

function buildBugStatsByField(bugs, field, values) {
    return values.reduce((stats, value) => {
        stats[value] = bugs.filter(bug => bug[field] === value).length;
        return stats;
    }, {});
}

function renderStatusChart(data) {
    const chart = document.getElementById('status-chart');
    const maxValue = Math.max(...Object.values(data));

    chart.innerHTML = Object.entries(data).map(([status, count]) => {
        const height = maxValue > 0 ? (count / maxValue) * 200 : 0;
        return `
            <div class="chart-bar">
                <div class="chart-bar-fill" style="height: ${height}px;" title="${status}: ${count}"></div>
                <label>${status}</label>
                <strong>${count}</strong>
            </div>
        `;
    }).join('');
}

function renderSeverityChart(data) {
    const chart = document.getElementById('severity-chart');
    const maxValue = Math.max(...Object.values(data));

    chart.innerHTML = Object.entries(data).map(([severity, count]) => {
        const height = maxValue > 0 ? (count / maxValue) * 200 : 0;
        return `
            <div class="chart-bar">
                <div class="chart-bar-fill" style="height: ${height}px;" title="${severity}: ${count}"></div>
                <label>${severity}</label>
                <strong>${count}</strong>
            </div>
        `;
    }).join('');
}

// Admin Statistics
async function loadAdminStatistics() {
    try {
        const stats = await api.getDashboardStats();
        const users = await api.getUsers();
        
        // Update admin stats
        document.getElementById('admin-total-bugs').textContent = stats.total_bugs;
        document.getElementById('admin-open-bugs').textContent = stats.open_bugs;
        document.getElementById('admin-resolved-bugs').textContent = stats.resolved;
        document.getElementById('admin-total-users').textContent = stats.total_users;
        
        // Count active users
        const activeUsers = users.filter(u => u.status === 'active').length;
        document.getElementById('admin-active-users').textContent = activeUsers;
        
        // Get current user's last login
        const currentUser = authAPI.getCurrentUser();
        const userDetail = users.find(u => u.id == currentUser.id);
        if (userDetail && userDetail.last_login) {
            document.getElementById('admin-last-login').textContent = new Date(userDetail.last_login).toLocaleString();
        }
    } catch (error) {
        console.error('Error loading admin statistics:', error);
    }
}

// Bugs Section
async function loadBugs() {
    try {
        const user = authAPI.getCurrentUser();
        
        // If user is a developer, show only their assigned bugs
        if (user.role === 'developer') {
            const response = await fetch(`/api/developer/${user.id}/bugs`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                }
            });
            allBugs = await response.json();
        } else {
            // Admin and user roles see all bugs
            allBugs = await api.getBugs();
        }
        
        displayBugs(allBugs);
    } catch (error) {
        console.error('Error loading bugs:', error);
        showNotification('Error loading bugs', 'error');
    }
}

function displayBugs(bugs) {
    const bugsList = document.getElementById('bugs-list');

    if (bugs.length === 0) {
        bugsList.innerHTML = '<div class="empty-state">No bugs found</div>';
        return;
    }

    bugsList.innerHTML = bugs.map(bug => {
        console.log(`DEBUG: Creating bug item - ID: ${bug.id}, Title: ${bug.title}`);
        return `
        <div class="bug-item ${bug.severity}" onclick="console.log('Clicked bug with ID: ${bug.id}'); viewBugDetails(${bug.id}); console.log('After viewBugDetails, currentBugId is: ' + currentBugId);">
            <div class="bug-header">
                <div class="bug-title">#${bug.id} - ${bug.title}</div>
                <div class="bug-badges">
                    <span class="badge badge-status ${bug.status}">${bug.status.replace('_', ' ')}</span>
                    <span class="badge badge-severity ${bug.severity}">${bug.severity}</span>
                </div>
            </div>
            <p style="color: #666; margin: 0.5rem 0;">${bug.description.substring(0, 100)}...</p>
            <div class="bug-meta">
                <span>📝 Created by: ${bug.created_by ? bug.created_by.email : 'Unknown'}</span>
                <span>👤 ${bug.assigned_to ? `Assigned to: ${bug.assigned_to.email}` : 'Unassigned'}</span>
                <span>📅 ${new Date(bug.created_at).toLocaleDateString()}</span>
            </div>
        </div>
    `;
    }).join('');
}

function filterBugs() {
    const search = document.getElementById('search-bugs').value.toLowerCase();
    const status = document.getElementById('filter-status').value;
    const severity = document.getElementById('filter-severity').value;

    const filtered = allBugs.filter(bug => {
        const matchesSearch = bug.title.toLowerCase().includes(search) ||
                            bug.description.toLowerCase().includes(search);
        const matchesStatus = !status || bug.status === status;
        const matchesSeverity = !severity || bug.severity === severity;

        return matchesSearch && matchesStatus && matchesSeverity;
    });

    displayBugs(filtered);
}

// My Bugs Section
let myBugsList = [];

async function loadMyBugs() {
    try {
        console.log('📋 Loading my bugs...');
        const user = authAPI.getCurrentUser();
        console.log('👤 Current user:', user);
        
        // Use the api helper which now includes auth headers
        const allBugs = await api.getBugs();
        console.log('All bugs from API:', allBugs);
        
        // Filter to show only bugs created by current user
        // Convert both IDs to integers for proper comparison
        const userIdInt = parseInt(user.id);
        myBugsList = allBugs.filter(bug => {
            const bugCreatorId = bug.created_by ? parseInt(bug.created_by.id) : null;
            console.log(`Comparing Bug ${bug.id}: creator=${bugCreatorId}, user=${userIdInt}, match=${bugCreatorId === userIdInt}`);
            return bugCreatorId === userIdInt;
        });
        
        console.log('📋 Filtered my bugs:', myBugsList);
        displayMyBugs(myBugsList);
    } catch (error) {
        console.error('❌ Error loading my bugs:', error);
        showNotification('Error loading your bugs: ' + error.message, 'error');
    }
}

function displayMyBugs(bugs) {
    const bugsList = document.getElementById('my-bugs-list');

    if (bugs.length === 0) {
        bugsList.innerHTML = '<div class="empty-state">You haven\'t reported any bugs yet. <a href="#" onclick="showSection(\'report\')">Report a bug now</a></div>';
        return;
    }

    bugsList.innerHTML = bugs.map((bug, index) => {
        const statusColors = {
            'pending': '#7f8c8d',
            'open': '#ff6b6b',
            'in_progress': '#ffd93d',
            'resolved': '#6bcf7f',
            'closed': '#a0a0a0'
        };
        
        const severityIcons = {
            'low': '🟢',
            'medium': '🟡',
            'high': '🔴',
            'critical': '⚫'
        };

        return `
        <div class="bug-item ${bug.severity}" onclick="viewBugDetails(${bug.id});" style="cursor: pointer;">
            <div class="bug-header">
                <div class="bug-title">#${bugs.length - index} - ${bug.title}</div>
                <div class="bug-badges">
                    <span class="badge badge-status ${bug.status}" style="background-color: ${statusColors[bug.status] || '#999'};">${bug.status.replace('_', ' ').toUpperCase()}</span>
                    <span class="badge badge-severity ${bug.severity}">${severityIcons[bug.severity]} ${bug.severity.toUpperCase()}</span>
                </div>
            </div>
            <p style="color: #666; margin: 0.5rem 0;">${bug.description.substring(0, 100)}...</p>
            <div class="bug-meta">
                <span>📅 Created: ${new Date(bug.created_at).toLocaleDateString()}</span>
                <span>👤 ${bug.assigned_to ? `Assigned to: ${bug.assigned_to.email}` : '⏳ Unassigned'}</span>
                <span>💬 ${bug.comments ? bug.comments.length : 0} comments</span>
            </div>
        </div>
    `;
    }).join('');
}

function filterMyBugs() {
    const search = document.getElementById('search-my-bugs').value.toLowerCase();
    const status = document.getElementById('filter-my-bugs-status').value;
    const severity = document.getElementById('filter-my-bugs-severity').value;

    const filtered = myBugsList.filter(bug => {
        const matchesSearch = bug.title.toLowerCase().includes(search) ||
                            bug.description.toLowerCase().includes(search);
        const matchesStatus = !status || bug.status === status;
        const matchesSeverity = !severity || bug.severity === severity;

        return matchesSearch && matchesStatus && matchesSeverity;
    });

    displayMyBugs(filtered);
}

async function viewBugDetails(bugId) {
    try {
        console.log(`DEBUG viewBugDetails called with bugId: ${bugId} (type: ${typeof bugId})`);
        currentBugId = bugId;
        console.log(`DEBUG currentBugId set to: ${currentBugId}`);
        
        const bug = await api.getBug(bugId);
        const comments = await api.getBugComments(bugId);
        
        // Fetch attachments
        let attachments = [];
        try {
            const attachmentsResponse = await fetch(`/api/bugs/${bugId}/attachments`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                }
            });
            if (attachmentsResponse.ok) {
                attachments = await attachmentsResponse.json();
            }
        } catch (e) {
            console.log('No attachments found for this bug');
        }
        
        // Check if user is admin
        const isAdmin = authAPI.isAdmin();
        console.log('DEBUG: Current user role:', authAPI.getCurrentUser().role);
        console.log('DEBUG: Is admin?', isAdmin);
        
        const statusButtonHTML = isAdmin ? `
                <div style="display: flex; gap: 0.5rem; align-items: center;">
                    <select id="status-select-${bug.id}" class="filter-select" style="flex: 1; min-width: 150px;">
                        <option value="pending" ${bug.status === 'pending' ? 'selected' : ''}>Pending</option>
                        <option value="open" ${bug.status === 'open' ? 'selected' : ''}>Open</option>
                        <option value="in_progress" ${bug.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
                        <option value="resolved" ${bug.status === 'resolved' ? 'selected' : ''}>Resolved</option>
                        <option value="closed" ${bug.status === 'closed' ? 'selected' : ''}>Closed</option>
                    </select>
                    <button onclick="updateBugStatus()" class="btn btn-primary btn-small">Update</button>
                </div>` : '';
        
        // Admin can assign developers
        let assignmentHTML = '';
        if (isAdmin) {
            assignmentHTML = `
                <div style="margin: 1rem 0; padding: 1rem; background: #e3f2fd; border-radius: 4px; border: 1px solid #2196f3;">
                    <h4 style="margin-bottom: 0.5rem;">👨‍💻 Assign Developer</h4>
                    <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                        <select id="developer-select-${bug.id}" class="filter-select" style="flex: 1; min-width: 150px;">
                            <option value="">Loading developers...</option>
                        </select>
                        <button onclick="assignDeveloperToBug(${bug.id})" class="btn btn-primary btn-small">Assign</button>
                    </div>
                </div>
            `;
        }

        // Format attachments HTML
        const attachmentsHTML = attachments.length > 0 ? `
            <div style="margin: 1rem 0; padding: 1rem; background: #f0f8ff; border-radius: 4px; border: 1px solid #90caf9;">
                <h4 style="margin-top: 0;">📎 Attached Files (${attachments.length})</h4>
                ${attachments.map(att => `
                    <div style="margin: 0.8rem 0; padding: 0.8rem; background: white; border-radius: 3px; display: flex; justify-content: space-between; align-items: center; border-left: 3px solid #2196f3;">
                        <div style="flex: 1;">
                            <strong>${att.file_name}</strong>
                            <br/>
                            <small style="color: #666;">Size: ${(att.file_size / 1024).toFixed(2)} KB | Type: ${att.file_type}</small>
                            <br/>
                            <small style="color: #999;">Uploaded: ${new Date(att.uploaded_at).toLocaleString()}</small>
                            ${(att.file_type || '').startsWith('image/') ? `
                                <div style="margin-top: 0.75rem;">
                                    <img src="${att.file_url}" alt="${att.file_name}" style="max-width: 100%; max-height: 220px; border-radius: 6px; border: 1px solid #ddd;" />
                                </div>
                            ` : ''}
                        </div>
                        <a href="${att.file_url}" target="_blank" class="btn btn-primary btn-small" style="margin-left: 1rem;">📥 View</a>
                    </div>
                `).join('')}
            </div>
        ` : '';

        const detailContent = document.getElementById('bug-detail-content');
        detailContent.innerHTML = `
            <h2>#${bug.id} - ${bug.title}</h2>
            <div style="margin: 1rem 0;">
                <span class="badge badge-status ${bug.status}">${bug.status.replace('_', ' ')}</span>
                <span class="badge badge-severity ${bug.severity}">${bug.severity}</span>
            </div>

            <div style="background: #f9f9f9; padding: 1rem; border-radius: 4px; margin: 1rem 0;">
                <h4>Description</h4>
                <p>${bug.description}</p>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin: 1rem 0;">
                <div>
                    <strong>Created by:</strong>
                    <p>${bug.created_by ? bug.created_by.email : 'Unknown'}</p>
                </div>
                <div>
                    <strong>Assigned To:</strong>
                    <p>${bug.assigned_to ? bug.assigned_to.email : 'Unassigned'}</p>
                </div>
                <div>
                    <strong>Created:</strong>
                    <p>${new Date(bug.created_at).toLocaleString()}</p>
                </div>
                <div>
                    <strong>Last Updated:</strong>
                    <p>${new Date(bug.updated_at).toLocaleString()}</p>
                </div>
            </div>

            ${attachmentsHTML}

            ${assignmentHTML}

            <div style="margin: 1rem 0; display: flex; gap: 0.5rem;">
                ${statusButtonHTML}
                <button onclick="closeBugModal()" class="btn btn-secondary btn-small">Close</button>
            </div>
        `;

        // Display comments
        const commentsSection = document.getElementById('bug-comments');
        if (comments.length > 0) {
            commentsSection.innerHTML = `
                <h3>Comments (${comments.length})</h3>
                <div class="comments-section">
                    ${comments.map(comment => `
                        <div class="comment">
                            <div>
                                <span class="comment-author">${comment.author.email || 'Unknown User'}</span>
                                <span class="comment-date">${new Date(comment.created_at).toLocaleString()}</span>
                            </div>
                            <div class="comment-content">${comment.comment}</div>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            commentsSection.innerHTML = '<h3>No comments yet</h3>';
        }

        // Load developers for assignment (admin only)
        if (isAdmin) {
            await loadDevelopersForAssignment(bugId);
        }

        // Show modal
        document.getElementById('bug-modal').classList.remove('hidden');
    } catch (error) {
        console.error('Error loading bug details:', error);
        showNotification('Error loading bug details', 'error');
    }
}

async function updateBugStatus() {
    const currentUser = authAPI.getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Only admins can update bug status', 'error');
        return;
    }

    const statusSelect = document.getElementById(`status-select-${currentBugId}`);
    if (!statusSelect) {
        showNotification('Error: Status select not found', 'error');
        return;
    }

    const newStatus = statusSelect.value;
    if (!newStatus) {
        showNotification('Please select a status', 'error');
        return;
    }

    try {
        console.log(`Updating bug ${currentBugId} to status: ${newStatus}`);
        const response = await api.updateBug(currentBugId, { status: newStatus });
        console.log('Update response:', response);
        showNotification('Bug status updated successfully', 'success');
        closeBugModal();
        loadBugs();
    } catch (error) {
        console.error('Error updating bug:', error);
        const errorMsg = error.message || 'Error updating bug';
        showNotification(errorMsg, 'error');
    }
}

function closeBugModal() {
    document.getElementById('bug-modal').classList.add('hidden');
    currentBugId = null;
}

// ========== DEVELOPER ASSIGNMENT FUNCTIONS (ADMIN) ==========

async function loadDevelopersForAssignment(bugId) {
    try {
        console.log(`🔍 DEBUG: loadDevelopersForAssignment called for bugId: ${bugId}`);
        
        // Get the current bug to see who's assigned
        const bugResponse = await fetch(`/api/bugs/${bugId}`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        const bugData = await bugResponse.json();
        console.log('🐛 Current bug data:', bugData);
        
        // Get all users from the API
        const response = await fetch('/api/users', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        
        if (!response.ok) {
            console.error('❌ Failed to load developers, status:', response.status);
            return;
        }
        
        const users = await response.json();
        console.log('📋 All users from API:', users);
        
        // Filter for ONLY developers (not admins)
        const developers = Array.isArray(users) ? users.filter(user => user.role === 'developer') : [];
        console.log('👨‍💻 Filtered developers:', developers);
        
        // Populate the developer dropdown using unique ID
        const selectId = `developer-select-${bugId}`;
        console.log(`🔍 Looking for select element with ID: ${selectId}`);
        
        const select = document.getElementById(selectId);
        
        if (!select) {
            console.warn(`⚠️  Select element NOT found with ID: ${selectId}`);
            console.log('📍 Available elements:', document.querySelectorAll('select').length, 'selects on page');
            return;
        }
        
        console.log(`✅ Found select element, populating with ${developers.length} developers`);
        
        // Clear previous options
        select.innerHTML = '<option value="">-- Select Developer --</option>';
        
        // Get the currently assigned developer ID
        const currentAssignedId = bugData.assigned_to ? bugData.assigned_to.id : null;
        
        developers.forEach(dev => {
            const option = document.createElement('option');
            option.value = dev.id;
            option.textContent = `${dev.email}`;
            
            // Pre-select if this is the currently assigned developer
            if (currentAssignedId && dev.id === currentAssignedId) {
                option.selected = true;
                console.log(`  ✓ Added and PRE-SELECTED: ${dev.email}`);
            } else {
                console.log(`  ✓ Added: ${dev.email}`);
            }
            
            select.appendChild(option);
        });
        
        // Also show current assignment if exists
        if (bugData.assigned_to) {
            console.log(`📌 Currently assigned to: ${bugData.assigned_to.email}`);
        }
        
        console.log(`✅ Successfully loaded ${developers.length} developers`);
    } catch (error) {
        console.error('❌ Error loading developers:', error);
    }
}

async function assignDeveloperToBug(bugId) {
    try {
        console.log(`🔍 DEBUG: assignDeveloperToBug called for bugId: ${bugId}`);
        
        const selectId = `developer-select-${bugId}`;
        console.log(`🔍 Looking for select with ID: ${selectId}`);
        
        const developerSelect = document.getElementById(selectId);
        
        if (!developerSelect) {
            console.error(`❌ Select element not found: ${selectId}`);
            showNotification('❌ Error: Developer selection not available', 'error');
            return;
        }
        
        const developerId = developerSelect.value;
        console.log(`👨‍💻 Selected developer ID: ${developerId}`);
        
        if (!developerId) {
            showNotification('⚠️ Please select a developer', 'error');
            return;
        }
        
        console.log(`🚀 Assigning bug ${bugId} to developer ${developerId}...`);
        
        // Call the assign endpoint
        const response = await fetch(`/api/bugs/${bugId}/assign`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            },
            body: JSON.stringify({
                assigned_to: parseInt(developerId)
            })
        });
        
        console.log(`📊 Response status: ${response.status}`);
        
        const responseData = await response.json();
        console.log(`📋 Response data:`, responseData);
        
        if (response.ok) {
            console.log(`✅ Success! Developer assigned`);
            showNotification('✅ Developer assigned successfully! 👨‍💻', 'success');
            closeBugModal();
            loadBugs(); // Reload to show the update
        } else {
            console.error('❌ Server error:', responseData);
            showNotification(responseData.error || '❌ Error assigning developer', 'error');
        }
    } catch (error) {
        console.error('❌ Error assigning developer:', error);
        showNotification('❌ Error: ' + error.message, 'error');
    }
}

// Report Bug Section
async function uploadBugAttachment(bugId, file, uploadedBy) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploaded_by', parseInt(uploadedBy, 10));

    const response = await fetch(`/api/bugs/${bugId}/attachments`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        },
        body: formData
    });

    const responseData = await response.json();
    if (!response.ok) {
        throw new Error(responseData.error || 'Failed to upload attachment');
    }

    return responseData;
}

async function handleReportSubmit(e) {
    e.preventDefault();
    console.log('🐛 Bug report form submitted');

    // Get form values
    const titleInput = document.getElementById('report-title');
    const descriptionInput = document.getElementById('report-description');
    const severityInput = document.getElementById('report-severity');
    
    console.log('Form elements found:', {
        title: !!titleInput,
        description: !!descriptionInput,
        severity: !!severityInput
    });
    
    const title = titleInput ? titleInput.value.trim() : '';
    const description = descriptionInput ? descriptionInput.value.trim() : '';
    const severity = severityInput ? severityInput.value : 'medium';
    
    // Validate required fields
    if (!title) {
        showNotification('❌ Title is required', 'error');
        console.error('Missing title');
        return;
    }
    
    if (!description) {
        showNotification('❌ Description is required', 'error');
        console.error('Missing description');
        return;
    }
    
    // Get current user
    const currentUser = authAPI.getCurrentUser();
    console.log('👤 Current user:', currentUser);
    
    if (!currentUser || !currentUser.id) {
        showNotification('❌ User not authenticated', 'error');
        console.error('User not found in localStorage');
        return;
    }

    const bugData = {
        title: title,
        description: description,
        severity: severity,
        created_by: parseInt(currentUser.id)
    };

    console.log('📝 Bug data:', bugData);

    const comments = document.getElementById('report-comments')?.value.trim() || '';
    const screenshotFiles = Array.from(document.getElementById('report-screenshots')?.files || []);

    try {
        console.log('🚀 Sending bug creation request...');
        const createdBug = await api.createBug(bugData);
        console.log('✅ Bug created successfully:', createdBug);
        
        // Add initial comment if provided
        if (comments) {
            console.log('💬 Adding comment:', comments);
            try {
                await api.addComment(createdBug.id, comments, currentUser.id);
            } catch (commentError) {
                console.warn('⚠️ Comment add failed (but bug was created):', commentError);
            }
        }
        
        showNotification('✅ Bug report submitted successfully! Bug #' + createdBug.id, 'success');
        if (screenshotFiles.length > 0) {
            console.log(`Uploading ${screenshotFiles.length} screenshot(s)...`);
            try {
                await Promise.all(
                    screenshotFiles.map(file => uploadBugAttachment(createdBug.id, file, currentUser.id))
                );
            } catch (attachmentError) {
                console.warn('Screenshot upload failed (but bug was created):', attachmentError);
                showNotification('Bug created, but one or more screenshots failed to upload', 'error');
            }
        }

        document.getElementById('report-form').reset();
        
        // Reload all bug data
        console.log('🔄 Refreshing data...');
        await loadBugs();
        await loadMyBugs();
        await loadDashboard();  // Refresh dashboard stats
        
        // Switch to My Bugs section to show the new bug immediately
        showSection('my-bugs');
        
        
    } catch (error) {
        console.error('❌ Error submitting bug report:', error);
        console.log('Error details:', error.message);
        console.log('Full error:', error);
        showNotification(`❌ Error: ${error.message || 'Failed to submit bug'}`, 'error');
    }
}

// Users Section
async function loadUsers() {
    try {
        allUsers = await api.getUsers();
        displayUsers(allUsers);
    } catch (error) {
        console.error('Error loading users:', error);
        showNotification('Error loading users', 'error');
    }
}

function displayUsers(users) {
    const usersList = document.getElementById('users-list');

    if (users.length === 0) {
        usersList.innerHTML = '<div class="empty-state">No users found</div>';
        return;
    }

    // Create a detailed table
    const tableHTML = `
        <div class="users-table-container-fullscreen">
            <table class="users-table-fullscreen">
                <thead>
                    <tr>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Created</th>
                        <th>Last Login</th>
                        <th>2FA</th>
                    </tr>
                </thead>
                <tbody>
                    ${users.map(user => {
                        const createdDate = new Date(user.created_at);
                        const lastLoginDate = user.last_login ? new Date(user.last_login) : null;
                        const statusColor = user.status === 'active' ? '#4caf50' : user.status === 'inactive' ? '#ff9800' : '#f44336';
                        
                        return `
                            <tr class="user-row ${user.status}">
                                <td class="email-cell"><strong>${user.email}</strong></td>
                                <td>
                                    <span class="role-badge role-${user.role}">
                                        ${user.role === 'admin' ? '👨‍💼' : user.role === 'developer' ? '👨‍💻' : '👤'} ${user.role}
                                    </span>
                                </td>
                                <td>
                                    <span class="status-badge" style="background: ${statusColor}; color: white; padding: 4px 8px; border-radius: 4px; font-size: 0.85rem; font-weight: 600; display: inline-block;">
                                        ${user.status}
                                    </span>
                                </td>
                                <td class="date-cell">
                                    ${createdDate.toLocaleDateString()}
                                </td>
                                <td class="login-cell">
                                    ${lastLoginDate ? lastLoginDate.toLocaleDateString() : '<span style="color: #999;">Never</span>'}
                                </td>
                                <td>
                                    ${user.is_2fa_enabled ? '<span style="color: #4caf50; font-weight: bold; font-size: 0.9rem;">✓</span>' : '<span style="color: #999; font-size: 0.9rem;">✗</span>'}
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>

        <style>
            .users-table-container-fullscreen {
                width: 100vw;
                max-width: none;
                height: calc(100vh - 200px);
                overflow-y: auto;
                overflow-x: hidden;
                margin: -2rem -20px 0 -20px;
                padding: 1rem 20px;
                background: #f5f5f5;
                box-sizing: border-box;
            }

            .users-table-fullscreen {
                width: 100%;
                border-collapse: collapse;
                background: white;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }

            .users-table-fullscreen thead {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                position: sticky;
                top: 0;
                z-index: 10;
            }

            .users-table-fullscreen th {
                padding: 1rem 0.8rem;
                text-align: left;
                font-weight: 700;
                font-size: 0.95rem;
                border-bottom: 2px solid #667eea;
                white-space: normal;
                word-wrap: break-word;
                width: auto;
            }

            .users-table-fullscreen th:nth-child(1) { width: 22%; }
            .users-table-fullscreen th:nth-child(2) { width: 11%; }
            .users-table-fullscreen th:nth-child(3) { width: 11%; }
            .users-table-fullscreen th:nth-child(4) { width: 12%; }
            .users-table-fullscreen th:nth-child(5) { width: 12%; }
            .users-table-fullscreen th:nth-child(6) { width: 10%; }
            .users-table-fullscreen th:nth-child(7) { width: 22%; }

            .users-table-fullscreen td {
                padding: 1rem 0.8rem;
                border-bottom: 1px solid #eee;
                font-size: 0.9rem;
                width: auto;
            }

            .users-table-fullscreen td:nth-child(1) { width: 22%; }
            .users-table-fullscreen td:nth-child(2) { width: 11%; }
            .users-table-fullscreen td:nth-child(3) { width: 11%; }
            .users-table-fullscreen td:nth-child(4) { width: 12%; }
            .users-table-fullscreen td:nth-child(5) { width: 12%; }
            .users-table-fullscreen td:nth-child(6) { width: 10%; }
            .users-table-fullscreen td:nth-child(7) { width: 22%; }

            .users-table-fullscreen tbody tr {
                transition: all 0.2s ease;
            }

            .users-table-fullscreen tbody tr:hover {
                background: #f8f9fa;
            }

            .users-table-fullscreen tbody tr.active {
                border-left: 4px solid #4caf50;
                background: #f1f8f4;
            }

            .users-table-fullscreen tbody tr.inactive {
                border-left: 4px solid #ff9800;
                background: #fff3e0;
            }

            .users-table-fullscreen tbody tr.suspended {
                border-left: 4px solid #f44336;
                background: #ffebee;
            }

            .role-badge {
                padding: 2px 4px;
                border-radius: 12px;
                font-size: 0.7rem;
                font-weight: 600;
                display: inline-block;
                white-space: nowrap;
            }

            .role-admin {
                background: #ffcdd2;
                color: #c62828;
            }

            .role-developer {
                background: #bbdefb;
                color: #1565c0;
            }

            .role-user {
                background: #e1bee7;
                color: #6a1b9a;
            }

            .date-cell, .login-cell {
                font-size: 0.85rem;
                line-height: 1.4;
            }

            .btn-tiny {
                padding: 0.5rem 0.7rem;
                font-size: 0.85rem;
                border: none;
                border-radius: 3px;
                cursor: pointer;
                transition: all 0.2s;
                white-space: nowrap;
            }

            .btn-info {
                background: #2196f3;
                color: white;
            }

            .btn-info:hover {
                background: #1976d2;
            }

            .btn-warning {
                background: #ff9800;
                color: white;
            }

            .btn-warning:hover {
                background: #f57c00;
            }
        </style>
    `;

    usersList.innerHTML = tableHTML;
}

async function editUser(userId) {
    const user = allUsers.find(u => u.id === userId);
    if (!user) {
        showNotification('User not found', 'error');
        return;
    }
    showNotification(`Editing user: ${user.email}`, 'info');
    // TODO: Implement edit user functionality
}

async function toggleUserStatus(userId, currentStatus) {
    const user = allUsers.find(u => u.id === userId);
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    
    const confirmed = confirm(`Change ${user.email} status from ${currentStatus} to ${newStatus}?`);
    if (!confirmed) return;
    
    try {
        await api.updateUser(userId, { status: newStatus });
        showNotification(`User status updated to ${newStatus}`, 'success');
        loadUsers();
    } catch (error) {
        console.error('Error updating user:', error);
        showNotification('Error updating user status', 'error');
    }
}

// ========== DEVELOPER FUNCTIONS ==========

async function loadDeveloperDashboard() {
    try {
        const user = authAPI.getCurrentUser();
        console.log(`📊 Loading developer dashboard for user ${user.id}`);
        configureDeveloperDashboardLayout();
        
        const response = await fetch(`/api/developer/${user.id}/dashboard`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        
        console.log(`📈 Response status: ${response.status}`);
        const stats = await response.json();
        console.log(`📋 Stats received:`, stats);
        
        if (!response.ok) {
            console.error('❌ Error response:', stats);
            return;
        }
        
        // Update all stat elements
        const totalBugsEl = document.getElementById('dev-total-bugs');
        
        if (totalBugsEl) totalBugsEl.textContent = stats.total_assigned || 0;
        
        console.log('✅ Dashboard stats updated');
        
        await loadDeveloperAssignedBugs();
    } catch (error) {
        console.error('❌ Error loading developer dashboard:', error);
        showNotification('Error loading developer dashboard', 'error');
    }
}

function configureDeveloperDashboardLayout() {
    const statCards = document.querySelectorAll('#developer-dashboard .dev-stat-card');

    statCards.forEach((card, index) => {
        card.classList.toggle('hidden', index !== 0);
    });

    const totalTitle = statCards[0]?.querySelector('h3');
    if (totalTitle) {
        totalTitle.textContent = 'Total Assigned Bugs';
    }
}

async function loadDeveloperAssignedBugs() {
    try {
        const user = authAPI.getCurrentUser();
        const status = document.getElementById('dev-filter-status').value;
        let url = `/api/developer/${user.id}/bugs`;
        if (status) {
            url += `?status=${status}`;
        }
        
        const response = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        const bugs = await response.json();
        displayDeveloperBugs(bugs);
    } catch (error) {
        console.error('Error loading developer bugs:', error);
        showNotification('Error loading your assigned bugs', 'error');
    }
}

function displayDeveloperBugs(bugs) {
    const bugsList = document.getElementById('dev-bugs-list');
    
    if (bugs.length === 0) {
        bugsList.innerHTML = '<div class="empty-state">No assigned bugs</div>';
        return;
    }
    
    bugsList.innerHTML = bugs.map(bug => `
        <div class="bug-item" onclick="viewDeveloperBugDetail(${bug.id})">
            <div class="bug-header">
                <div class="bug-title">#${bug.id} - ${bug.title}</div>
                <div class="bug-badges">
                    <span class="badge badge-status ${bug.status}">${bug.status.replace('_', ' ')}</span>
                    <span class="badge badge-severity ${bug.severity}">${bug.severity}</span>
                </div>
            </div>
            <p>${bug.description.substring(0, 100)}...</p>
            <div class="bug-meta">
                <span>📝 Reported by: ${bug.created_by ? bug.created_by.email : 'Unknown'}</span>
                <span>📅 ${new Date(bug.created_at).toLocaleDateString()}</span>
            </div>
        </div>
    `).join('');
}

async function viewDeveloperBugDetail(bugId) {
    try {
        const user = authAPI.getCurrentUser();
        const response = await fetch(`/api/bugs/${bugId}`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        const bug = await response.json();
        
        // Get attachments  
        const attachmentsResponse = await fetch(`/api/bugs/${bugId}/attachments`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        const attachments = await attachmentsResponse.json();
        
        // Get comments
        const commentsResponse = await fetch(`/api/bugs/${bugId}/comments`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        const comments = await commentsResponse.json();
        
        const attachmentsHTML = attachments.length > 0 ? `
            <div style="margin: 1rem 0; padding: 1rem; background: #f0f8ff; border-radius: 4px;">
                <h4>📎 Attached Files (${attachments.length})</h4>
                ${attachments.map(att => `
                    <div style="margin: 0.5rem 0; padding: 0.5rem; background: white; border-radius: 3px; display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <strong>${att.file_name}</strong>
                            <br/>
                            <small>Size: ${(att.file_size / 1024).toFixed(2)} KB | Type: ${att.file_type}</small>
                            <br/>
                            <small style="color: #999;">Uploaded: ${new Date(att.uploaded_at).toLocaleString()}</small>
                            ${(att.file_type || '').startsWith('image/') ? `
                                <div style="margin-top: 0.75rem;">
                                    <img src="${att.file_url}" alt="${att.file_name}" style="max-width: 100%; max-height: 220px; border-radius: 6px; border: 1px solid #ddd;" />
                                </div>
                            ` : ''}
                        </div>
                        <a href="${att.file_url}" target="_blank" class="btn btn-primary btn-small">View</a>
                    </div>
                `).join('')}
            </div>
        ` : '';
        
        const statusButtons = `
            <div style="display: flex; gap: 0.5rem; margin: 1rem 0;">
                ${bug.status !== 'in_progress' ? `<button onclick="updateDevBugStatus(${bugId}, 'in_progress')" class="btn btn-primary btn-small">Start Work</button>` : ''}
                ${bug.status !== 'resolved' ? `<button onclick="updateDevBugStatus(${bugId}, 'resolved')" class="btn btn-success btn-small">Mark Resolved</button>` : ''}
                <button onclick="closeDevBugModal()" class="btn btn-secondary btn-small">Close</button>
            </div>
        `;
        
        const modalContent = document.getElementById('dev-bug-modal');
        modalContent.innerHTML = `
            <div class="modal-content" style="max-width: 800px;">
                <button onclick="closeDevBugModal()" style="float: right; background: none; border: none; font-size: 1.5rem; cursor: pointer;">✕</button>
                <h2>#${bug.id} - ${bug.title}</h2>
                <div style="margin: 1rem 0;">
                    <span class="badge badge-status ${bug.status}">${bug.status.replace('_', ' ')}</span>
                    <span class="badge badge-severity ${bug.severity}">${bug.severity}</span>
                </div>

                <div style="background: #f9f9f9; padding: 1rem; border-radius: 4px; margin: 1rem 0;">
                    <h4>Description</h4>
                    <p>${bug.description}</p>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin: 1rem 0;">
                    <div>
                        <strong>Reported by:</strong>
                        <p>${bug.created_by ? bug.created_by.email : 'Unknown'}</p>
                    </div>
                    <div>
                        <strong>Created:</strong>
                        <p>${new Date(bug.created_at).toLocaleString()}</p>
                    </div>
                </div>

                ${attachmentsHTML}

                <div style="margin-top: 1.5rem; border-top: 1px solid #ddd; padding-top: 1rem;">
                    <h4>Comments (${comments.length})</h4>
                    ${comments.length > 0 ? comments.map(comment => `
                        <div style="background: #f5f5f5; padding: 0.8rem; margin: 0.5rem 0; border-radius: 3px;">
                            <strong>${comment.author.email}</strong> • ${new Date(comment.created_at).toLocaleString()}
                            <br/>
                            <p>${comment.comment}</p>
                        </div>
                    `).join('') : '<p style="color: #999;">No comments yet</p>'}
                </div>

                ${statusButtons}
            </div>
        `;
        
        modalContent.classList.remove('hidden');
    } catch (error) {
        console.error('Error loading bug details:', error);
        showNotification('Error loading bug details', 'error');
    }
}

async function updateDevBugStatus(bugId, newStatus) {
    try {
        const user = authAPI.getCurrentUser();
        const developerId = parseInt(user.id, 10);
        const response = await fetch(`/api/bugs/${bugId}/${newStatus === 'resolved' ? 'resolve' : 'update-progress'}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            },
            body: JSON.stringify({
                developer_id: developerId,
                resolution_notes: ''
            })
        });
        
        if (response.ok) {
            showNotification(`Bug status updated to ${newStatus.replace('_', ' ')}`, 'success');
            closeDevBugModal();
            loadDeveloperAssignedBugs();
        } else {
            const error = await response.json();
            showNotification(error.error || 'Error updating bug status', 'error');
        }
    } catch (error) {
        console.error('Error updating bug status:', error);
        showNotification('Error updating bug status', 'error');
    }
}

function closeDevBugModal() {
    document.getElementById('dev-bug-modal').classList.add('hidden');
}

function showAddUserForm() {
    document.getElementById('add-user-form').classList.remove('hidden');
}

function hideAddUserForm() {
    document.getElementById('add-user-form').classList.add('hidden');
}

async function addNewUser() {
    const userData = {
        username: document.getElementById('new-username').value,
        email: document.getElementById('new-email').value,
        role: document.getElementById('new-role').value,
        password: 'default123', // Default password
        status: 'active'
    };

    if (!userData.email) {
        showNotification('Email is required', 'error');
        return;
    }

    try {
        await api.createUser(userData);
        showNotification('User created successfully!', 'success');
        hideAddUserForm();
        document.getElementById('add-user-form').reset();
        loadUsers();
    } catch (error) {
        console.error('Error creating user:', error);
        showNotification('Error creating user', 'error');
    }
}

// Utility Functions
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `message ${type}`;
    notification.textContent = message;
    notification.style.position = 'fixed';
    notification.style.top = '20px';
    notification.style.right = '20px';
    notification.style.zIndex = '9999';
    notification.style.minWidth = '300px';

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.style.opacity = '0';
        notification.style.transition = 'opacity 0.3s';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}
