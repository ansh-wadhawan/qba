/**
 * ============================================================================
 * AdminSettings.jsx — Admin Settings Page
 * ============================================================================
 *
 * Allows administrators to toggle whether new user registrations are open.
 *
 * FEATURES:
 *   - Toggle switch for registration control
 *   - Confirmation dialog when disabling registrations
 *   - Toast notification on success/error
 *   - Loading indicator during API calls
 * ============================================================================
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, ShieldAlert, UserPlus, LogOut } from 'lucide-react';
import './AdminSettings.css';


const AdminSettings = ({ token, user, logout }) => {
  const [registrationsClosed, setRegistrationsClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState(null);

  // Confirmation dialog state
  const [showConfirm, setShowConfirm] = useState(false);

  // Toast state
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  /**
   * Fetch current registration status from backend.
   */
  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/admin/settings/registrations', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch settings');
      const data = await res.json();
      setRegistrationsClosed(data.registrationsClosed);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  /**
   * Send the toggle update to the backend.
   */
  const updateStatus = async (newValue) => {
    setUpdating(true);
    try {
      const res = await fetch('/admin/settings/registrations', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ registrationsClosed: newValue }),
      });

      if (!res.ok) throw new Error('Failed to update settings');

      const data = await res.json();
      setRegistrationsClosed(data.registrationsClosed);
      showToast(
        data.registrationsClosed
          ? 'Registrations closed'
          : 'Registrations enabled',
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUpdating(false);
    }
  };

  /**
   * Handle toggle click.
   * If turning OFF (closing registrations), show confirmation first.
   */
  const handleToggle = () => {
    if (updating) return;

    if (!registrationsClosed) {
      // About to close registrations → ask for confirmation
      setShowConfirm(true);
    } else {
      // Re-opening registrations → no confirmation needed
      updateStatus(false);
    }
  };

  const confirmClose = () => {
    setShowConfirm(false);
    updateStatus(true);
  };

  return (
    <div className="admin-settings animate-slide-up">
      {/* Page header */}
      <div className="screen-header">
        <h2>Settings</h2>
        <p>Manage system configuration</p>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="settings-state">
          <Loader2 size={32} className="spinner" />
          <p>Loading settings…</p>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="settings-state settings-error">
          <ShieldAlert size={32} />
          <p>{error}</p>
          <button className="btn-secondary" style={{ width: 'auto', marginTop: 8 }} onClick={fetchStatus}>
            Retry
          </button>
        </div>
      )}

      {/* Settings content */}
      {!loading && !error && (
        <div className="settings-card card">
          <div className="settings-card-header">
            <UserPlus size={20} />
            <h3>Registration Control</h3>
          </div>

          <div className="settings-row">
            <div className="settings-label">
              <span className="settings-label-text">Allow New Registrations</span>
              <span className={`settings-status-badge ${registrationsClosed ? 'closed' : 'open'}`}>
                {registrationsClosed ? 'Closed' : 'Open'}
              </span>
            </div>

            {/* Toggle switch */}
            <button
              className={`toggle-switch ${!registrationsClosed ? 'active' : ''}`}
              onClick={handleToggle}
              disabled={updating}
              aria-label="Toggle registrations"
            >
              {updating ? (
                <Loader2 size={14} className="spinner toggle-spinner" />
              ) : (
                <span className="toggle-knob" />
              )}
            </button>
          </div>

          <p className="settings-description">
            When disabled, new users cannot create accounts.
            Existing users will still be able to log in.
          </p>
        </div>
      )}

      {/* User profile card + sign out */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{
          width: 48, height: 48, borderRadius: '50%',
          backgroundColor: 'var(--color-primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#000', fontSize: 20, fontWeight: 'bold',
        }}>
          {user.name.charAt(0)}
        </div>
        <div>
          <h3 style={{ margin: 0 }}>{user.name}</h3>
          <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: 14 }}>{user.email}</p>
          <span className="badge" style={{ marginTop: 4, backgroundColor: 'rgba(255,255,255,0.1)' }}>
            {user.role.toUpperCase()}
          </span>
        </div>
      </div>

      <button
        className="btn-secondary"
        onClick={logout}
        style={{ color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}
      >
        <LogOut size={18} />
        Sign Out
      </button>

      {/* Confirmation Dialog Overlay */}
      {showConfirm && (
        <div className="confirm-overlay" onClick={() => setShowConfirm(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-icon">
              <ShieldAlert size={32} />
            </div>
            <h3>Close Registrations?</h3>
            <p>
              New users will not be able to create accounts until registrations
              are re-opened. Existing users can still log in.
            </p>
            <div className="confirm-actions">
              <button className="btn-secondary" onClick={() => setShowConfirm(false)}>
                Cancel
              </button>
              <button
                className="btn-primary"
                style={{ backgroundColor: 'var(--color-danger)' }}
                onClick={confirmClose}
              >
                Close Registrations
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`settings-toast ${toast.type}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default AdminSettings;
