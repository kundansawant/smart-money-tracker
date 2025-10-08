// -- SUPABASE SETUP --
const SUPABASE_URL = 'https://huqgztsjnbzdubswkeuh.supabase.co';
const SUPABASE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh1cWd6dHNqbmJ6ZHVic3drZXVoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk3NTY2OTAsImV4cCI6MjA3NTMzMjY5MH0.OB48PL8ss23Q6qn9dJmvhMEThUOPlSduOyZT1tIT5QY';

// UMD build exposes `supabase` global with `createClient` function.
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
// -- END SUPABASE SETUP --

const $ = (selector) => document.querySelector(selector);

const ui = {
  showModal: (id) => {
    const modal = $(`#${id}`);
    if (!modal) return;
    modal.style.display = 'flex';
    setTimeout(() => {
      modal.classList.add('show');
      modal.querySelector('input')?.focus();
    }, 10);
  },
  hideModal: (id) => {
    const modal = $(`#${id}`);
    if (!modal) return;
    modal.classList.remove('show');
    setTimeout(() => (modal.style.display = 'none'), 300);
  },
  updateError: (id, msg) => {
    const el = $(`#${id}`);
    if (!el) return;
    const err = el.parentElement.querySelector('.error-message');
    if (err) err.textContent = msg;
  },
  updateAuthUI: (user) => {
    const userInfo = $('#userInfo');
    const loginBtn = $('#loginBtn');
    if (userInfo) userInfo.style.display = user ? 'flex' : 'none';
    if (loginBtn) loginBtn.style.display = user ? 'none' : 'block';
    if (user) {
      const nameEl = $('#userInfo .user-name');
      if (nameEl) nameEl.textContent = user.user_metadata?.full_name || user.email;
    }
  },
};

const handleAuth = async (action, payload) => {
  const res = await action(payload);
  const error = res.error || null;
  const isLogin = payload && payload.email && payload.password && !payload.options;
  const isSignup = payload && payload.email && payload.password && payload.options;

  ui.updateError(isLogin ? 'loginEmail' : 'signupEmail', error?.message || '');
  if (!error) {
    if (isLogin) ui.hideModal('loginModal');
    if (isSignup) ui.hideModal('signupModal');
    ['loginForm', 'signupForm'].forEach((id) => {
      const f = $(`#${id}`);
      if (f) f.reset();
    });
    if (isSignup) alert('Signup successful! Please check your email to confirm your account.');
  }
  return res;
};


const login = (email, password) =>
  handleAuth(supabaseClient.auth.signInWithPassword, { email, password });
const signup = (name, email, password) =>
  handleAuth(supabaseClient.auth.signUp, {
    email,
    password,
    options: { data: { full_name: name } },
  });

supabaseClient.auth.onAuthStateChange((_, session) => {
  const user = session?.user || null;
  ui.updateAuthUI(user);
  if (user) render();
  else {
    const expensesEl = $('#expenses');
    if (expensesEl) expensesEl.innerHTML = '';
    const totalEl = $('#totalAmount');
    if (totalEl) totalEl.textContent = '\u20b90';
    const todayEl = $('#todayAmount');
    if (todayEl) todayEl.textContent = '\u20b90';
  }
});

const fetchExpenses = async () => {
  const { data, error } = await supabaseClient.from('expenses').select('*').order('date', { ascending: false });
  if (error) console.error('Error fetching expenses:', error);
  return data || [];
};

const render = async () => {
  const listEl = $('#expenses');
  if (!listEl) return;
  listEl.innerHTML = '<li class="meta">Loading...</li>';
  try {
    const items = await fetchExpenses();
    if (!items.length) {
      listEl.innerHTML = '<li class="meta">No expenses yet.</li>';
      const totalEl = $('#totalAmount');
      if (totalEl) totalEl.textContent = '\u20b90';
      return;
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const { total, todayTotal } = items.reduce(
      ({ total, todayTotal }, it) => ({
        total: total + parseFloat(it.amount),
        todayTotal: todayTotal + (it.date?.slice(0, 10) === todayStr ? parseFloat(it.amount) : 0),
      }),
      { total: 0, todayTotal: 0 }
    );

    listEl.innerHTML = items
      .map(
        (it) => `
      <li>
        <div class="li-left">
          <div>
            <div class="title">${it.notes || it.category || 'Expense'}</div>
            <div class="meta"><span class="badge badge-${(it.category || 'other').toLowerCase()}">${
          it.category || 'Other'
        }</span> \u2022 ${new Date(it.date).toLocaleDateString()}</div>
          </div>
        </div>
        <div style="text-align:right">
          <div class="amount">\u20b9${Number(it.amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
          <div style="margin-top:6px">
            <button class="small-btn" data-id="${it.id}">Delete</button>
          </div>
        </div>
      </li>
    `
      )
      .join('');

    const totalEl = $('#totalAmount');
    if (totalEl)
      totalEl.textContent = `\u20b9${Number(total).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
    const todayEl = $('#todayAmount');
    if (todayEl)
      todayEl.textContent = `\u20b9${Number(todayTotal).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  } catch (err) {
    listEl.innerHTML = '<li class="meta">Error loading expenses</li>';
    console.error(err);
  }
};

const deleteExpense = async (id) => {
  if (confirm('Delete expense?')) {
    const { error } = await supabaseClient.from('expenses').delete().match({ id });
    if (error) {
      console.error('Error deleting expense:', error);
      alert('Failed to delete expense.');
    } else render();
  }
};

$('#expenseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  if (!form.amount || !form.amount.value || !form.amount.value.trim()) return alert('Please enter amount');
  // Ensure user is logged in before adding expense
  const { data: authData } = await supabaseClient.auth.getUser();
  const user = authData?.user || null;
  if (!user) return alert('You must be logged in to add an expense');

  const { error } = await supabaseClient.from('expenses').insert([
    {
      amount: parseFloat(form.amount.value),
      category: form.category.value,
      date: form.date.value || new Date().toISOString().slice(0, 10),
      notes: form.notes.value,
      user_id: user.id,
    },
  ]);
  if (error) {
    console.error('Error adding expense:', error);
    alert('Failed to add expense.');
  } else {
    form.reset();
    render();
  }
});

// Global click handler for modals and buttons
document.addEventListener('click', (e) => {
  // Close modals when clicking overlay or close button
  if (e.target.matches('.close-btn') || e.target.classList.contains('modal')) {
    const modal = e.target.closest('.modal');
    if (modal) ui.hideModal(modal.id);
    return;
  }
  if (e.target.matches('[data-modal]')) {
    ui.showModal(e.target.dataset.modal);
    return;
  }
  if (e.target.matches('.small-btn')) {
    deleteExpense(e.target.dataset.id);
    return;
  }
  if (e.target.id === 'loginBtn') {
    ui.showModal('loginModal');
    return;
  }
  if (e.target.id === 'logoutBtn') {
    supabaseClient.auth.signOut();
    return;
  }
  if (e.target.id === 'showSignup') {
    ui.hideModal('loginModal');
    ui.showModal('signupModal');
    return;
  }
  if (e.target.id === 'showLogin') {
    ui.hideModal('signupModal');
    ui.showModal('loginModal');
    return;
  }
  if (e.target.id === 'clearBtn') {
    const f = $('#expenseForm');
    if (f) f.reset();
  }
});

const validateAndSubmit = (form, callback) => {
  let isValid = true;
  form.querySelectorAll('input[required], select[required]').forEach((input) => {
    const val = input.value || '';
    if (!val.toString().trim()) {
      const label = (input.labels && input.labels[0] && input.labels[0].textContent) || input.id || 'Field';
      ui.updateError(input.id, `${label} is required`);
      isValid = false;
    } else {
      ui.updateError(input.id, '');
    }
  });
  if (isValid) callback();
};

$('#loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  validateAndSubmit(form, () => login(form.email.value, form.password.value));
});
$('#signupForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.password.value !== form.confirmPassword.value) {
    ui.updateError('confirmPassword', 'Passwords do not match');
    return;
  }
  validateAndSubmit(form, () => signup(form.name.value, form.email.value, form.password.value));
});

// Close modals on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') ['loginModal', 'signupModal'].forEach((id) => ui.hideModal(id));
});
