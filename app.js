const isLocalHost = location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:';
const API_BASE = (isLocalHost ? 'http://localhost:8080' : '') + '/api';
let useLocalStore = false;
let currentUser = null;
let currentSession = null;

// Storage helpers
const storage = {
  get: (key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return key === 'users' ? [] : null;
    try { return JSON.parse(raw) || (key === 'users' ? [] : null); } catch { return key === 'users' ? [] : null; }
  },
  set: (key, value) => {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  }
};

// Auth helpers
const auth = {
  generateId: () => 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
  hashPassword: (password) => {
    let hash = 0;
    for (let i = 0; i < password.length; i++) {
      const char = password.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString();
  },
  validateEmail: (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
  getPasswordStrength: (password) => {
    if (password.length < 6) return 'weak';
    if (password.length < 8) return 'medium';
    if (/[A-Z]/.test(password) && /[0-9]/.test(password)) return 'strong';
    return 'medium';
  }
};

// UI helpers
const ui = {
  showModal: (modalId) => {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.style.display = 'flex';
      setTimeout(() => modal.classList.add('show'), 10);
      const firstInput = modal.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  },
  hideModal: (modalId) => {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('show');
      setTimeout(() => modal.style.display = 'none', 300);
    }
  },
  showError: (fieldId, message) => {
    const field = document.getElementById(fieldId);
    if (field) {
      const errorEl = field.parentNode.querySelector('.error-message');
      if (errorEl) errorEl.textContent = message;
    }
  },
  clearError: (fieldId) => {
    const field = document.getElementById(fieldId);
    if (field) {
      const errorEl = field.parentNode.querySelector('.error-message');
      if (errorEl) errorEl.textContent = '';
    }
  },
  updatePasswordStrength: (password) => {
    const strengthEl = document.querySelector('.password-strength');
    if (strengthEl) {
      const strength = auth.getPasswordStrength(password);
      strengthEl.className = `password-strength ${strength}`;
    }
  },
  updateAuthUI: () => {
    const userInfo = document.getElementById('userInfo');
    const loginBtn = document.getElementById('loginBtn');
    
    if (currentUser) {
      userInfo.style.display = 'flex';
      loginBtn.style.display = 'none';
      const userAvatar = userInfo.querySelector('.user-avatar');
      const userName = userInfo.querySelector('.user-name');
      if (userAvatar) userAvatar.textContent = currentUser.name.charAt(0).toUpperCase();
      if (userName) userName.textContent = currentUser.name;
    } else {
      userInfo.style.display = 'none';
      loginBtn.style.display = 'block';
    }
  }
};

// Auth functions
function login(email, password, rememberMe = false) {
  const users = storage.get('users');
  const user = users.find(u => u.email === email && u.password === auth.hashPassword(password));
  
  if (!user) {
    ui.showError('loginEmail', 'Invalid email or password');
    return false;
  }
  
  currentUser = user;
  currentSession = { userId: user.id, loginTime: Date.now(), rememberMe };
  storage.set('session', currentSession);
  ui.updateAuthUI();
  ui.hideModal('loginModal');
  document.getElementById('loginForm').reset();
  ui.clearError('loginEmail');
  ui.clearError('loginPassword');
  return true;
}

function signup(name, email, password) {
  const users = storage.get('users');
  
  if (users.find(u => u.email === email)) {
    ui.showError('signupEmail', 'Email already exists');
    return false;
  }
  
  const newUser = {
    id: auth.generateId(),
    name: name.trim(),
    email: email.trim(),
    password: auth.hashPassword(password),
    createdAt: Date.now()
  };
  
  users.push(newUser);
  storage.set('users', users);
  
  currentUser = newUser;
  currentSession = { userId: newUser.id, loginTime: Date.now(), rememberMe: false };
  storage.set('session', currentSession);
  ui.updateAuthUI();
  ui.hideModal('signupModal');
  document.getElementById('signupForm').reset();
  ['signupName', 'signupEmail', 'signupPassword', 'confirmPassword'].forEach(ui.clearError);
  return true;
}

function logout() {
  currentUser = null;
  currentSession = null;
  storage.set('session', null);
  ui.updateAuthUI();
}

function initAuth() {
  const session = storage.get('session');
  if (session) {
    const users = storage.get('users');
    const user = users.find(u => u.id === session.userId);
    if (user) {
      currentUser = user;
      currentSession = session;
    }
  }
  ui.updateAuthUI();
}

// Expense helpers
function getLocalExpenses() {
  return storage.get('expenses');
}

function setLocalExpenses(items) {
  storage.set('expenses', items);
}

function addLocalExpense(expense) {
  const items = getLocalExpenses();
  items.push(expense);
  setLocalExpenses(items);
}

function deleteLocalExpense(id) {
  const items = getLocalExpenses().filter(it => String(it.id) !== String(id));
  setLocalExpenses(items);
}

async function fetchExpenses() {
  if (useLocalStore) return getLocalExpenses();
  try {
  const res = await fetch(`${API_BASE}/expenses`);
    if (!res.ok) throw new Error(`Failed to load expenses (${res.status})`);
    return await res.json();
  } catch (err) {
    console.warn('API not reachable, using local storage for expenses');
    useLocalStore = true;
    return getLocalExpenses();
  }
}

function formatAmt(a) {
  return '₹' + Number(a).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function getInitial(text) {
  const t = (text || '').trim();
  return t ? t[0].toUpperCase() : 'E';
}

function slugifyCategory(cat) {
  return (cat || 'other').toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function getAvatarGradient(category) {
  const gradients = {
    food: 'linear-gradient(135deg,#ffb86b,#ff7ab6)',
    travel: 'linear-gradient(135deg,#6c63ff,#7dd3fc)',
    groceries: 'linear-gradient(135deg,#34d399,#6ee7b7)',
    bills: 'linear-gradient(135deg,#f59e0b,#f97316)',
    shopping: 'linear-gradient(135deg,#22c55e,#a3e635)'
  };
  return gradients[(category || '').toLowerCase()] || 'linear-gradient(135deg,#94a3b8,#c7d2fe)';
}

function escapeHtml(s) {
  if (!s) return '';
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

async function render() {
  const listEl = document.getElementById('expenses');
  const totalEl = document.getElementById('totalAmount');
  listEl.innerHTML = '<li class="meta">Loading...</li>';
  
  try {
    const items = await fetchExpenses();
    if (!items.length) {
      listEl.innerHTML = '<li class="meta">No expenses yet.</li>';
      totalEl.textContent = formatAmt(0);
      return;
    }
    
    listEl.innerHTML = '';
    let total = 0;
    let todayTotal = 0;
    const todayStr = new Date().toISOString().slice(0, 10);
    
    const sortedItems = [...items].sort((a, b) => {
      const ad = new Date(a.date || 0).getTime();
      const bd = new Date(b.date || 0).getTime();
      if (bd !== ad) return bd - ad;
      const ai = Number(a.id);
      const bi = Number(b.id);
      if (!Number.isNaN(bi) && !Number.isNaN(ai)) return bi - ai;
      return 0;
    });
    
    sortedItems.forEach(it => {
      total += parseFloat(it.amount);
      const itemDate = (it.date || '').toString().slice(0, 10);
      if (itemDate === todayStr) todayTotal += parseFloat(it.amount);
      
      const catText = it.category || 'Other';
      const notesText = it.notes || '';
      const displayTitle = escapeHtml((catText && notesText) ? `${catText} - ${notesText}` : (catText || notesText || 'Expense'));
      const initial = getInitial(it.category || it.notes || 'E');
      const avatarBg = getAvatarGradient(it.category);
      const cat = it.category || 'Other';
      const catSlug = slugifyCategory(cat);
      
      const li = document.createElement('li');
      li.innerHTML = `
        <div class="li-left">
          <div class="avatar" style="background:${avatarBg}">${escapeHtml(initial)}</div>
          <div>
            <div class="title">${displayTitle}</div>
            <div class="meta"><span class="badge badge-${escapeHtml(catSlug)}">${escapeHtml(cat)}</span> • ${new Date(it.date).toLocaleDateString()}</div>
          </div>
        </div>
        <div style="text-align:right">
          <div class="amount">${formatAmt(it.amount)}</div>
          <div style="margin-top:6px">
            <button class="small-btn" onclick="deleteExpense('${it.id}')">Delete</button>
          </div>
        </div>
      `;
      listEl.appendChild(li);
    });
    
    totalEl.textContent = formatAmt(total);
    const todayEl = document.getElementById('todayAmount');
    if (todayEl) todayEl.textContent = formatAmt(todayTotal);
  } catch (err) {
    listEl.innerHTML = '<li class="meta">Error loading expenses</li>';
    console.error(err);
  }
}

async function deleteExpense(id) {
  if (!confirm('Delete expense?')) return;
  if (useLocalStore) {
    deleteLocalExpense(id);
    render();
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/expenses/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Delete failed');
    render();
  } catch (err) {
    console.warn('API delete failed, removing locally');
    useLocalStore = true;
    deleteLocalExpense(id);
    render();
  }
}

// Event listeners
document.getElementById('expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const amount = document.getElementById('amount').value.trim();
  const category = document.getElementById('category').value.trim();
  const date = document.getElementById('date').value || new Date().toISOString().slice(0, 10);
  const notes = document.getElementById('notes').value.trim();
  if (!amount) return alert('Please enter amount');
  const generatedTitle = notes || (category ? `${category} expense` : 'Expense');

  try {
    if (useLocalStore) {
      const newItem = { id: Date.now().toString(), title: generatedTitle, amount: parseFloat(amount), category, date, notes };
      addLocalExpense(newItem);
    } else {
      const res = await fetch(`${API_BASE}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: generatedTitle, amount: parseFloat(amount), category, date, notes })
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Failed to add expense (${res.status}) ${text}`);
      }
    }
    document.getElementById('expenseForm').reset();
    render();
  } catch (err) {
    console.error(err);
    useLocalStore = true;
    const newItem = { id: Date.now().toString(), title: generatedTitle, amount: parseFloat(amount), category, date, notes };
    addLocalExpense(newItem);
    document.getElementById('expenseForm').reset();
    render();
  }
});

document.getElementById('clearBtn').addEventListener('click', () => document.getElementById('expenseForm').reset());

// Auth event listeners
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('close-btn')) {
    const modalId = e.target.getAttribute('data-modal');
    ui.hideModal(modalId);
  }
  if (e.target.classList.contains('modal')) {
    ui.hideModal(e.target.id);
  }
});

document.getElementById('loginBtn').addEventListener('click', () => ui.showModal('loginModal'));
document.getElementById('logoutBtn').addEventListener('click', logout);
document.getElementById('showSignup').addEventListener('click', () => {
  ui.hideModal('loginModal');
  ui.showModal('signupModal');
});
document.getElementById('showLogin').addEventListener('click', () => {
  ui.hideModal('signupModal');
  ui.showModal('loginModal');
});

document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const rememberMe = document.getElementById('rememberMe').checked;
  
  let isValid = true;
  if (!email) {
    ui.showError('loginEmail', 'Email is required');
    isValid = false;
  } else if (!auth.validateEmail(email)) {
    ui.showError('loginEmail', 'Please enter a valid email');
    isValid = false;
  } else {
    ui.clearError('loginEmail');
  }
  
  if (!password) {
    ui.showError('loginPassword', 'Password is required');
    isValid = false;
  } else {
    ui.clearError('loginPassword');
  }
  
  if (isValid) login(email, password, rememberMe);
});

document.getElementById('signupForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  
  let isValid = true;
  if (!name) {
    ui.showError('signupName', 'Name is required');
    isValid = false;
  } else {
    ui.clearError('signupName');
  }
  
  if (!email) {
    ui.showError('signupEmail', 'Email is required');
    isValid = false;
  } else if (!auth.validateEmail(email)) {
    ui.showError('signupEmail', 'Please enter a valid email');
    isValid = false;
  } else {
    ui.clearError('signupEmail');
  }
  
  if (!password) {
    ui.showError('signupPassword', 'Password is required');
    isValid = false;
  } else if (password.length < 6) {
    ui.showError('signupPassword', 'Password must be at least 6 characters');
    isValid = false;
  } else {
    ui.clearError('signupPassword');
  }
  
  if (!confirmPassword) {
    ui.showError('confirmPassword', 'Please confirm your password');
    isValid = false;
  } else if (password !== confirmPassword) {
    ui.showError('confirmPassword', 'Passwords do not match');
    isValid = false;
  } else {
    ui.clearError('confirmPassword');
  }
  
  if (isValid) signup(name, email, password);
});

document.getElementById('signupPassword').addEventListener('input', (e) => ui.updatePasswordStrength(e.target.value));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    ui.hideModal('loginModal');
    ui.hideModal('signupModal');
  }
});

// Initialize
render();
initAuth();
  }
});

