/**
 * ============================================================================
 * CROnboarding.jsx — CR Section Selection
 * ============================================================================
 *
 * A 2-step post-login flow for Class Representatives:
 *
 *   Step 1: Section Selection  — Searchable list of sections
 *   Step 2: Success Transition — Confirmation + navigate to /timetable
 *
 * PROPS:
 *   @param {Object} user       — Authenticated user object from useAuth
 *   @param {string} token      — JWT token for API calls
 *   @param {Function} updateUser — Updates the stored user in useAuth
 *
 * MAINTAINER NOTES:
 *   - User is already authenticated via Google OAuth before reaching here
 *   - Calls PATCH /auth/class to persist the section in MongoDB
 *   - The SECTIONS array should be replaced with an API fetch in production
 * ============================================================================
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, CheckCircle2, Loader2 } from 'lucide-react';
import './CROnboarding.css';


/* ── Constants ── */

const SECTIONS = [
  'CSE-A-1-first-year', 'CSE-A-1-second-year', 'CSE-A-1-third-year',
  'CSE-B-1-first-year', 'CSE-B-1-second-year', 'CSE-B-1-third-year',
  'CSE-C-1-first-year', 'CSE-C-1-second-year', 'CSE-C-1-third-year',
  'CSE-A-2-first-year', 'CSE-A-2-second-year', 'CSE-A-2-third-year',
  'CSE-B-2-first-year', 'CSE-B-2-second-year', 'CSE-B-2-third-year',
  'CSE-C-2-first-year', 'CSE-C-2-second-year', 'CSE-C-2-third-year',
  'ECE-A-1-first-year', 'ECE-A-1-second-year', 'ECE-A-1-third-year',
  'ECE-B-1-first-year', 'ECE-B-1-second-year', 'ECE-B-1-third-year',
  'ECI-A-2-first-year', 'ECI-A-2-second-year', 'ECI-A-2-third-year',
  'ECI-B-2-first-year', 'ECI-B-2-second-year', 'ECI-B-2-third-year',
  'CSA-1-first-year', 'CSA-1-second-year', 'CSA-1-third-year',
  'CSA-2-first-year', 'CSA-2-second-year', 'CSA-2-third-year',
  'CSH-1-first-year', 'CSH-1-second-year', 'CSH-1-third-year',
  'CSH-2-first-year', 'CSH-2-second-year', 'CSH-2-third-year',
  'CSD-1-first-year', 'CSD-1-second-year', 'CSD-1-third-year',
  'CSD-2-first-year', 'CSD-2-second-year', 'CSD-2-third-year',
];

/* ── Component ── */

const CROnboarding = ({ user, token, updateUser, logout }) => {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSection, setSelectedSection] = useState(null);
  const [slideDir, setSlideDir] = useState('right');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const goForward = (nextStep) => {
    setSlideDir('right');
    setStep(nextStep);
  };

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return SECTIONS;
    const q = searchQuery.toLowerCase();
    return SECTIONS.filter(s => s.toLowerCase().includes(q));
  }, [searchQuery]);

  /** Confirm section — persist to backend, then show success */
  const handleConfirmSection = async () => {
    if (!selectedSection) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/auth/class', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ classId: selectedSection }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to save section');
      }

      const data = await res.json();
      updateUser(data.user);
      goForward(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  /* Auto-redirect after success */
  useEffect(() => {
    if (step !== 2) return;
    const timer = setTimeout(() => handleFinish(), 3000);
    return () => clearTimeout(timer);
  }, [step]);

  const handleFinish = () => {
    navigate('/timetable', { replace: true });
  };


  return (
    <div className="cr-onboarding">
      {step === 1 && (
        <div className={`onb-step animate-step-${slideDir}`} key="step1">
          <button className="onb-back" onClick={() => logout()}>
            <ArrowLeft size={20} />
          </button>

          <div className="onb-signed-in-badge">
            <div className="onb-account-avatar small">
              {user?.name?.charAt(0) || '?'}
            </div>
            <span>{user?.email}</span>
          </div>

          <div className="onb-section-content">
            <h2>Select Your Section</h2>
            <p className="onb-subtitle">You'll manage the timetable for this section.</p>

            <div className="onb-search-wrapper">
              <Search size={16} className="onb-search-icon" />
              <input
                className="onb-search-input"
                type="text"
                placeholder="Search sections..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="onb-section-grid">
              {filteredSections.map(section => (
                <button
                  key={section}
                  className={`onb-section-card ${selectedSection === section ? 'selected' : ''}`}
                  onClick={() => setSelectedSection(section)}
                >
                  <span className="onb-section-name">{section}</span>
                  {selectedSection === section && (
                    <CheckCircle2 size={16} className="onb-section-check" />
                  )}
                </button>
              ))}

              {filteredSections.length === 0 && (
                <p className="onb-no-results">No sections match "{searchQuery}"</p>
              )}
            </div>
          </div>

          {error && (
            <p style={{ textAlign: 'center', color: 'var(--color-danger)', fontSize: 14, marginBottom: 8 }}>
              {error}
            </p>
          )}

          <div className="onb-actions">
            <button
              className="btn-primary"
              onClick={handleConfirmSection}
              disabled={!selectedSection || saving}
              style={{ opacity: selectedSection && !saving ? 1 : 0.5 }}
            >
              {saving ? (
                <><Loader2 size={18} className="spinner" /> Saving...</>
              ) : (
                `Confirm — ${selectedSection || '...'}`
              )}
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className={`onb-step animate-step-${slideDir}`} key="step2">
          <div className="onb-success">
            <div className="onb-success-icon">
              <CheckCircle2 size={64} />
            </div>

            <h1>You're all set!</h1>
            <p>You're set up as a Class Representative for</p>
            <span className="onb-section-badge">{selectedSection}</span>

            <div className="onb-actions" style={{ marginTop: 32 }}>
              <button className="btn-primary" onClick={handleFinish}>
                Go to Timetable
              </button>
              <p className="onb-auto-hint">Redirecting automatically...</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CROnboarding;
