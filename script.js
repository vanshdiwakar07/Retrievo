'use strict';

// Supabase browser configuration. The publishable key is intended for browser use;
// database access is protected by the Row Level Security policies in supabase_setup.sql.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://ynichttburiloeraisqp.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vWjSIy0tYabm1O-mHY0_qw_--oBNURO';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = id => document.getElementById(id);
const dlg = $('modal');
const authDlg = $('auth-modal');
let currentUser = null;
let items = [];
let authMode = 'signin';
let loading = false;
let notifications = [];

async function sendEventNotification(eventType, itemId = null) {
    if (!currentUser) return;
    try {
        const { error } = await supabase.functions.invoke('notify-event', {
            body: { event_type: eventType, item_id: itemId }
        });
        if (error) console.warn('Notification function:', error.message);
    } catch (error) {
        console.warn('Notification request failed:', error);
    }
}

async function loadNotifications() {
    if (!currentUser) {
        notifications = [];
        renderNotifications();
        return;
    }
    const { data, error } = await supabase
        .from('notifications')
        .select('id,title,body,created_at,read_at')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })
        .limit(30);
    if (error) {
        console.warn('Could not load notifications:', error.message);
        return;
    }
    notifications = data || [];
    renderNotifications();
}

function renderNotifications() {
    const unread = notifications.filter(note => !note.read_at).length;
    $('notification-count').textContent = unread > 9 ? '9+' : unread;
    $('notification-count').hidden = unread === 0;
    $('notification-list').innerHTML = notifications.length
        ? notifications.map(note => `<article class="notification-item ${note.read_at ? '' : 'unread'}" data-notification-id="${esc(note.id)}"><b>${esc(note.title)}</b><p>${esc(note.body)}</p><small>${new Date(note.created_at).toLocaleString()}</small></article>`).join('')
        : '<p class="notification-empty">No notifications yet.</p>';
}

async function markNotificationRead(id) {
    const { error } = await supabase.from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', id).eq('user_id', currentUser.id);
    if (!error) {
        const note = notifications.find(item => item.id === id);
        if (note) note.read_at = new Date().toISOString();
        renderNotifications();
    }
}

const icons = {
    'Electronics': '🎧', 'Books & Notes': '📚', 'Wallets & Cards': '👛',
    'Keys': '🔑', 'Bags': '🎒', 'Clothing': '🧥', 'Other': '📦'
};

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

function dateText(value) {
    if (!value) return '';
    return new Date(value + 'T12:00:00').toLocaleDateString(undefined, {
        day: 'numeric', month: 'short', year: 'numeric'
    });
}

function toast(message) {
    const element = $('toast');
    element.textContent = message;
    element.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => element.classList.remove('show'), 3000);
}

function setDateLimits() {
    const dateInput = $('date');
    const today = new Date();
    const localToday = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    dateInput.min = '2026-01-01';
    dateInput.max = localToday;
    dateInput.value = localToday;
}

function normalizeItem(row) {
    return {
        id: row.id,
        user_id: row.user_id,
        type: String(row.type || '').toLowerCase(),
        name: row.name || '',
        category: row.category || 'Other',
        date: row.date || '',
        location: row.location || '',
        description: row.description || '',
        reporter: row.reporter_name || 'Retrievo user',
        email: row.contact_email || '',
        phone: row.phone || '',
        status: String(row.status || 'active').toLowerCase()
    };
}

function render() {
    const query = $('search').value.toLowerCase().trim();
    const type = $('type').value;
    const category = $('category').value;
    const status = $('status').value;

    const visibleItems = items
        .filter(item =>
            (!query || [item.name, item.location, item.description, item.category, item.reporter].join(' ').toLowerCase().includes(query)) &&
            (type === 'all' || item.type === type) &&
            (category === 'all' || item.category === category) &&
            (status === 'all' || item.status === status)
        )
        .sort((a, b) => b.date.localeCompare(a.date));

    $('grid').innerHTML = visibleItems.map(item => `
        <article class="card">
            <div class="cardtop">
                <span class="pill ${item.status === 'returned' ? 'returned' : item.type}">
                    ${item.status === 'returned' ? 'Returned' : item.type === 'lost' ? 'Lost item' : 'Found item'}
                </span>
                <span class="cat">${esc(item.category)}</span>
            </div>
            <div class="emoji">${icons[item.category] || '📦'}</div>
            <h3>${esc(item.name)}</h3>
            <p class="desc">${esc(item.description)}</p>
            <div class="meta">⌖ ${esc(item.location)} &nbsp; · &nbsp; ◷ ${dateText(item.date)}</div>
            <div class="actions">
                <button class="secondary" data-act="view" data-id="${esc(item.id)}">View details</button>
                ${item.status === 'active' && item.user_id === currentUser?.id ? `<button data-act="return" data-id="${esc(item.id)}">Mark returned</button>` : ''}
            </div>
        </article>
    `).join('');

    $('empty').hidden = visibleItems.length > 0;
    $('grid').hidden = visibleItems.length === 0;
    $('total').textContent = items.length;
    $('lost-count').textContent = items.filter(item => item.type === 'lost' && item.status === 'active').length;
    $('found-count').textContent = items.filter(item => item.type === 'found' && item.status === 'active').length;
    $('returned-count').textContent = items.filter(item => item.status === 'returned').length;
}

async function loadItems() {
    if (!currentUser) {
        items = [];
        render();
        return;
    }
    loading = true;
    $('grid').innerHTML = '<p class="note">Loading campus reports…</p>';
    const { data, error } = await supabase
        .from('items')
        .select('id,user_id,name,category,type,description,location,date,phone,status,reporter_name,contact_email,created_at')
        .order('created_at', { ascending: false });
    loading = false;
    if (error) {
        console.error('Supabase load error:', error);
        toast(`Could not load reports: ${error.message}`);
        items = [];
    } else {
        items = (data || []).map(normalizeItem);
    }
    render();
}

function updateAuthUI() {
    $('auth-button').textContent = currentUser ? 'Sign out' : 'Sign in';
    $('user-label').textContent = currentUser ? (currentUser.email || 'Signed in') : 'Sign in to view campus reports';
    $('user-label').hidden = false;
    $('notification-wrap').hidden = !currentUser;
    ['open-report', 'add-report', 'lost-btn', 'found-btn'].forEach(id => {
        $(id).disabled = !currentUser;
        $(id).title = currentUser ? '' : 'Sign in to report an item';
    });
    $('report-note').textContent = currentUser
        ? 'Reports are shared with authenticated Retrievo users. Do not enter sensitive personal information.'
        : 'Sign in to submit a report.';
}

function openAuth(mode = 'signin') {
    authMode = mode;
    $('auth-title').textContent = mode === 'signup' ? 'Create your Retrievo account' : 'Sign in to Retrievo';
    $('auth-submit').textContent = mode === 'signup' ? 'Create account' : 'Sign in';
    $('auth-name-wrap').hidden = mode !== 'signup';
    $('auth-switch').textContent = mode === 'signup' ? 'Already have an account? Sign in' : 'New to Retrievo? Create an account';
    $('auth-form').reset();
    authDlg.showModal();
}

async function handleAuthSubmit(event) {
    event.preventDefault();
    const email = $('auth-email').value.trim();
    const password = $('auth-password').value;
    const submit = $('auth-submit');
    submit.disabled = true;
    try {
        if (authMode === 'signup') {
            const fullName = $('auth-name').value.trim();
            if (!fullName) throw new Error('Please enter your full name.');
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: { data: { full_name: fullName } }
            });
            if (error) throw error;
            authDlg.close();
            if (data.session) {
                currentUser = data.user;
                updateAuthUI();
                await loadItems();
                await sendEventNotification('signup');
                await loadNotifications();
                toast('Account created. Welcome to Retrievo!');
            } else {
                toast('Account created. Check your email to confirm, then sign in.');
                openAuth('signin');
            }
        } else {
            const { data, error } = await supabase.auth.signInWithPassword({ email, password });
            if (error) throw error;
            currentUser = data.user;
            authDlg.close();
            updateAuthUI();
            await loadItems();
            toast('Signed in successfully.');
            await sendEventNotification('login');
            await loadNotifications();
        }
    } catch (error) {
        toast(error.message || 'Authentication failed.');
    } finally {
        submit.disabled = false;
    }
}

async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
        toast(error.message);
        return;
    }
    currentUser = null;
    items = [];
    notifications = [];
    renderNotifications();
    updateAuthUI();
    render();
    toast('You have signed out.');
}

function openForm(type = 'lost') {
    if (!currentUser) {
        openAuth('signin');
        toast('Sign in before reporting an item.');
        return;
    }
    $('form').reset();
    $('item-type').value = type;
    $('modal-title').textContent = type === 'lost' ? 'Report a lost item' : 'Report a found item';
    setDateLimits();
    dlg.showModal();
}

async function submitReport(event) {
    event.preventDefault();
    if (!currentUser) {
        dlg.close();
        openAuth('signin');
        return;
    }

    const phone = $('phone').value.trim();
    const date = $('date').value;
    const today = new Date();
    const todayString = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    if (!/^[6-9]\d{9}$/.test(phone)) {
        $('phone').setCustomValidity('Enter a valid 10-digit Indian mobile number starting with 6–9.');
        $('phone').reportValidity();
        $('phone').setCustomValidity('');
        return;
    }
    if (date < '2026-01-01' || date > todayString) {
        $('date').setCustomValidity('Choose a date between 1 January 2026 and today.');
        $('date').reportValidity();
        $('date').setCustomValidity('');
        return;
    }

    const payload = {
        user_id: currentUser.id,
        name: $('name').value.trim(),
        category: $('item-category').value,
        type: $('item-type').value,
        description: $('description').value.trim(),
        location: $('location').value.trim(),
        date,
        phone,
        status: 'active',
        reporter_name: $('reporter').value.trim(),
        contact_email: $('email').value.trim()
    };
    if (!payload.name || !payload.location || !payload.reporter_name || !payload.contact_email || !payload.description) {
        toast('Please complete all required fields.');
        return;
    }

    const submit = $('form').querySelector('button[type="submit"]');
    submit.disabled = true;
    const { data, error } = await supabase.from('items').insert(payload).select().single();
    submit.disabled = false;
    if (error) {
        console.error('Supabase insert error:', error);
        toast(`Could not save report: ${error.message}`);
        return;
    }
    items.unshift(normalizeItem(data));
    dlg.close();
    $('search').value = '';
    $('type').value = 'all';
    $('category').value = 'all';
    $('status').value = 'active';
    render();
    $('browse').scrollIntoView({ behavior: 'smooth' });
    toast('Report saved to the shared Retrievo database.');
    await sendEventNotification('report_created', data.id);
    await loadNotifications();
}

async function handleGridClick(event) {
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    const item = items.find(record => record.id === button.dataset.id);
    if (!item) return;

    if (button.dataset.act === 'view') {
        alert(`${item.name}\n\nType: ${item.type.toUpperCase()}\nCategory: ${item.category}\nDate: ${dateText(item.date)}\nLocation: ${item.location}\n\nDescription: ${item.description}\n\nReported by: ${item.reporter}\nContact email: ${item.email}\nContact phone: ${item.phone || 'Not provided'}\n\nVerify ownership before returning an item.`);
    } else if (button.dataset.act === 'return' && item.user_id === currentUser?.id && confirm(`Mark "${item.name}" as returned?`)) {
        const { error } = await supabase.from('items').update({ status: 'returned' }).eq('id', item.id).eq('user_id', currentUser.id);
        if (error) {
            toast(`Could not update report: ${error.message}`);
            return;
        }
        item.status = 'returned';
        render();
        await sendEventNotification('item_returned', item.id);
        await loadNotifications();
        toast('Status updated in the shared database.');
    }
}

['search', 'type', 'category', 'status'].forEach(id => {
    $(id).addEventListener(id === 'search' ? 'input' : 'change', render);
});
['open-report', 'add-report'].forEach(id => $(id).addEventListener('click', () => openForm()));
$('lost-btn').addEventListener('click', () => openForm('lost'));
$('found-btn').addEventListener('click', () => openForm('found'));
$('close').addEventListener('click', () => dlg.close());
$('cancel').addEventListener('click', () => dlg.close());
$('item-type').addEventListener('change', event => {
    $('modal-title').textContent = event.target.value === 'lost' ? 'Report a lost item' : 'Report a found item';
});
$('form').addEventListener('submit', submitReport);
$('grid').addEventListener('click', handleGridClick);
$('auth-button').addEventListener('click', () => currentUser ? signOut() : openAuth('signin'));
$('auth-switch').addEventListener('click', () => openAuth(authMode === 'signup' ? 'signin' : 'signup'));
$('auth-close').addEventListener('click', () => authDlg.close());
$('auth-form').addEventListener('submit', handleAuthSubmit);

$('notification-button').addEventListener('click', async () => {
    const panel = $('notification-panel');
    panel.hidden = !panel.hidden;
    $('notification-button').setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) await loadNotifications();
});
$('notification-refresh').addEventListener('click', loadNotifications);
$('notification-list').addEventListener('click', async event => {
    const row = event.target.closest('[data-notification-id]');
    if (row) await markNotificationRead(row.dataset.notificationId);
});

setDateLimits();
updateAuthUI();
render();
supabase.auth.getSession().then(async ({ data, error }) => {
    if (error) console.error('Session check failed:', error);
    currentUser = data?.session?.user || null;
    updateAuthUI();
    await loadItems();
    await loadNotifications();
});
supabase.auth.onAuthStateChange((_event, session) => {
    const nextUser = session?.user || null;
    if (nextUser?.id !== currentUser?.id) {
        currentUser = nextUser;
        updateAuthUI();
        loadItems();
        loadNotifications();
    }
});
