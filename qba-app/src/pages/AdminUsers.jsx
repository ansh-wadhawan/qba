/**
 * ============================================================================
 * AdminUsers.jsx — Admin User Management Panel
 * ============================================================================
 *
 * Full CRUD interface for admin user management:
 *   - View all users in a searchable, filterable table
 *   - Change roles (student ↔ cr)  — admin roles are protected
 *   - Ban users for 1 week
 *   - Delete user accounts
 *   - Batch-save role changes via a sticky "Save Changes" button
 *
 * MAINTAINER NOTES:
 *   - All API calls use the JWT token passed as a prop.
 *   - Role changes are batched locally; only modified users are sent on save.
 *   - Ban/Delete are immediate (not batched) and require confirmation dialogs.
 * ============================================================================
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Loader2, AlertTriangle, Search, Trash2, ShieldBan, Save, X, Check } from 'lucide-react';
import './AdminUsers.css';


/* ── Constants ── */
const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'student', label: 'Students' },
  { value: 'cr', label: 'CRs' },
  { value: 'admin', label: 'Admins' },
  { value: 'banned', label: 'Banned' },
];


/* ── Confirmation Dialog ── */
const ConfirmDialog = ({ title, message, onConfirm, onCancel, danger }) => (
  <div className="confirm-overlay" onClick={onCancel}>
    <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
      <h3>{title}</h3>
      <p>{message}</p>
      <div className="confirm-actions">
        <button className="btn-confirm-cancel" onClick={onCancel}>Cancel</button>
        <button
          className={`btn-confirm-action ${danger ? 'danger' : ''}`}
          onClick={onConfirm}
        >
          Confirm
        </button>
      </div>
    </div>
  </div>
);


/* ── Toast Notification ── */
const Toast = ({ message, type, onClose }) => (
  <div className={`toast toast-${type}`}>
    {type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
    <span>{message}</span>
    <button className="toast-close" onClick={onClose}><X size={14} /></button>
  </div>
);


/* ── Main Component ── */
const AdminUsers = ({ token }) => {
  // Data state
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Dirty tracking for role changes: { [userId]: newRole }
  const [pendingRoles, setPendingRoles] = useState({});
  const [saving, setSaving] = useState(false);

  // Confirmation dialog
  const [confirmDialog, setConfirmDialog] = useState(null);

  // Toast
  const [toast, setToast] = useState(null);

  // Auto-dismiss toast after 3s
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  /* ── Data Fetching ── */
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Server error (${res.status})`);
      }
      const data = await res.json();
      setUsers(data);
    } catch (err) {
      console.error('Fetch users error:', err.message);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);


  /* ── Filtering Logic ── */
  const filteredUsers = useMemo(() => {
    let list = users;

    // Search by name or email
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      );
    }

    // Filter by role or banned status
    if (roleFilter !== 'all') {
      if (roleFilter === 'banned') {
        list = list.filter((u) => u.bannedUntil && new Date(u.bannedUntil) > new Date());
      } else {
        list = list.filter((u) => u.role === roleFilter);
      }
    }

    return list;
  }, [users, searchQuery, roleFilter]);


  /* ── Role Change (local) ── */
  const handleRoleChange = (userId, newRole) => {
    // Find the original role
    const user = users.find((u) => u.id === userId);
    if (!user) return;

    if (user.role === newRole) {
      // Revert — remove from pending
      setPendingRoles((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    } else {
      setPendingRoles((prev) => ({ ...prev, [userId]: newRole }));
    }
  };

  const isDirty = Object.keys(pendingRoles).length > 0;


  /* ── Save All Role Changes ── */
  const handleSave = async () => {
    if (!isDirty) return;
    setSaving(true);

    try {
      const entries = Object.entries(pendingRoles);
      const results = await Promise.allSettled(
        entries.map(([userId, role]) =>
          fetch(`/admin/users/${userId}/role`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ role }),
          }).then(async (res) => {
            if (!res.ok) {
              const body = await res.json().catch(() => ({}));
              throw new Error(body.message || 'Failed');
            }
            return res.json();
          })
        )
      );

      const failCount = results.filter((r) => r.status === 'rejected').length;
      if (failCount > 0) {
        setToast({ message: `${failCount} update(s) failed.`, type: 'error' });
      } else {
        setToast({ message: 'All changes saved successfully.', type: 'success' });
      }

      setPendingRoles({});
      fetchUsers(); // Refresh list
    } catch (err) {
      setToast({ message: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };


  /* ── Ban User ── */
  const handleBan = (user) => {
    setConfirmDialog({
      title: 'Ban User',
      message: `Ban "${user.name}" for 1 week? This will also delete their schedules.`,
      danger: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetch(`/admin/users/${user.id}/ban`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.message || 'Ban failed');
          }
          const data = await res.json();
          setToast({ message: `${user.name} banned until ${data.bannedUntil}.`, type: 'success' });
          fetchUsers();
        } catch (err) {
          setToast({ message: err.message, type: 'error' });
        }
      },
    });
  };


  /* ── Delete User ── */
  const handleDelete = (user) => {
    setConfirmDialog({
      title: 'Delete User',
      message: `Permanently delete "${user.name}"? This action cannot be undone.`,
      danger: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetch(`/admin/users/${user.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.message || 'Delete failed');
          }
          setToast({ message: `${user.name} has been deleted.`, type: 'success' });
          // Remove from pending if present
          setPendingRoles((prev) => {
            const next = { ...prev };
            delete next[user.id];
            return next;
          });
          fetchUsers();
        } catch (err) {
          setToast({ message: err.message, type: 'error' });
        }
      },
    });
  };


  /* ── Helpers ── */
  const isBanned = (user) => user.bannedUntil && new Date(user.bannedUntil) > new Date();
  const isAdmin = (user) => user.role === 'admin';

  const getDisplayRole = (user) => {
    if (pendingRoles[user.id]) return pendingRoles[user.id];
    return user.role;
  };


  /* ── Render ── */
  return (
    <div className="admin-users animate-slide-up">
      {/* Sticky Save Bar */}
      <div className={`save-bar ${isDirty ? 'visible' : ''}`}>
        <span className="save-bar-text">
          {Object.keys(pendingRoles).length} unsaved change(s)
        </span>
        <button
          className="btn-save"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? <Loader2 size={16} className="spinner" /> : <Save size={16} />}
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      {/* Page Header */}
      <div className="screen-header">
        <h2>User Management</h2>
        <p>{users.length} total users</p>
      </div>

      {/* Search + Filter Bar */}
      <div className="toolbar">
        <div className="search-box">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search users…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          className="filter-select"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          {FILTER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="state-msg">
          <Loader2 size={32} className="spinner" />
          <p>Loading users…</p>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="state-msg state-error">
          <AlertTriangle size={32} />
          <p>{error}</p>
          <button className="btn-secondary" style={{ width: 'auto', marginTop: 8 }} onClick={fetchUsers}>Retry</button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredUsers.length === 0 && (
        <div className="state-msg">
          <p>No users found.</p>
        </div>
      )}

      {/* User Cards */}
      {!loading && !error && filteredUsers.length > 0 && (
        <div className="user-list">
          {filteredUsers.map((user) => {
            const banned = isBanned(user);
            const admin = isAdmin(user);
            const modified = pendingRoles[user.id] !== undefined;
            const displayRole = getDisplayRole(user);

            return (
              <div
                key={user.id}
                className={`user-card ${modified ? 'modified' : ''} ${banned ? 'banned' : ''}`}
              >
                {/* Top row: avatar + info */}
                <div className="user-card-top">
                  <div className="user-avatar">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="user-info">
                    <span className="user-name">{user.name}</span>
                    <span className="user-email">{user.email}</span>
                    <div className="user-meta">
                      {user.classId && <span className="user-class">{user.classId}</span>}
                      <span className={`status-badge ${banned ? 'status-banned' : 'status-active'}`}>
                        {banned ? 'Banned' : 'Active'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom row: actions */}
                <div className="user-card-actions">
                  <select
                    className="role-select"
                    value={displayRole}
                    onChange={(e) => handleRoleChange(user.id, e.target.value)}
                    disabled={admin}
                    title={admin ? 'Admin role cannot be changed' : 'Change role'}
                  >
                    <option value="student">Student</option>
                    <option value="cr">CR</option>
                    {admin && <option value="admin">Admin</option>}
                  </select>

                  <button
                    className="btn-icon btn-ban"
                    onClick={() => handleBan(user)}
                    disabled={admin}
                    title={admin ? 'Cannot ban admin' : 'Ban for 1 week'}
                  >
                    <ShieldBan size={16} />
                  </button>

                  <button
                    className="btn-icon btn-delete"
                    onClick={() => handleDelete(user)}
                    disabled={admin}
                    title={admin ? 'Cannot delete admin' : 'Delete user'}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <ConfirmDialog
          title={confirmDialog.title}
          message={confirmDialog.message}
          danger={confirmDialog.danger}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}
    </div>
  );
};

export default AdminUsers;
