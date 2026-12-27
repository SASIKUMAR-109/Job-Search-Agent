import { useEffect, useState } from 'react';

export default function ProfilePanel({ profile, onProfileUpdated }) {
  const [open, setOpen] = useState(false);
  const [skillsInput, setSkillsInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [pastedResume, setPastedResume] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!profile) return;
    setSkillsInput((profile.skills || []).join(', '));
    setFullName(profile.fullNameToRedact || '');
  }, [profile]);

  const handleSaveProfile = async () => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skills: skillsInput,
          fullNameToRedact: fullName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save profile.');
      onProfileUpdated(data);
      setFeedback('Skills and redaction settings saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePastedResume = async () => {
    if (!pastedResume.trim()) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/profile/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: 'resume.txt',
          content: pastedResume,
          isBase64: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save resume.');
      onProfileUpdated(data);
      setPastedResume('');
      setShowPreview(true);
      setFeedback('Resume saved locally (gitignored). Review the redacted preview below.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      const isPdf = file.name.toLowerCase().endsWith('.pdf');
      let content = '';
      if (isPdf) {
        content = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = String(reader.result || '');
            const base64 = result.includes(',') ? result.split(',')[1] : result;
            resolve(base64);
          };
          reader.onerror = () => reject(new Error('Could not read file.'));
          reader.readAsDataURL(file);
        });
      } else {
        content = await file.text();
      }

      const res = await fetch('/api/profile/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          content,
          isBase64: isPdf,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to upload resume.');
      onProfileUpdated(data);
      setShowPreview(true);
      setFeedback(`Uploaded ${file.name} locally (gitignored). Check the redacted preview below.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
      event.target.value = '';
    }
  };

  const skillsCount = profile?.skills?.length || 0;

  return (
    <section className="panel-card">
      <button
        type="button"
        className="panel-header-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <div className="panel-title-wrap">
          <span className="panel-title">Resume &amp; Skills Profile</span>
          <span className="panel-meta">
            {profile?.hasResume ? `Resume: ${profile.resumeFileName}` : 'No resume yet'}
            {' · '}
            {skillsCount} {skillsCount === 1 ? 'skill' : 'skills'}
            {' · '}
            Gemini: {profile?.geminiConfigured ? profile.geminiModel : 'API key missing'}
          </span>
        </div>
        <span className="panel-chevron">{open ? 'Hide' : 'Edit'}</span>
      </button>

      {open && (
        <div className="panel-body">
          {error && <p className="inline-error">{error}</p>}
          {feedback && <p className="inline-success">{feedback}</p>}

          <div className="form-grid">
            <label className="field-block">
              <span className="field-label">Target Skills (comma-separated)</span>
              <input
                type="text"
                className="text-input"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="React, Node.js, Express, MongoDB, JavaScript, REST APIs"
              />
            </label>

            <label className="field-block">
              <span className="field-label">Your Name (removed before sending to Gemini)</span>
              <input
                type="text"
                className="text-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Optional: e.g. Sasi Kumar"
              />
            </label>
          </div>

          <div className="panel-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={handleSaveProfile}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Skills & Name'}
            </button>

            <label className="secondary-btn file-btn">
              Upload Resume (.pdf / .txt / .md)
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileUpload}
                disabled={saving}
                hidden
              />
            </label>
          </div>

          <label className="field-block" style={{ marginTop: 12 }}>
            <span className="field-label">Or paste resume text (stored locally in gitignored server/data/)</span>
            <textarea
              className="text-area"
              rows={4}
              value={pastedResume}
              onChange={(e) => setPastedResume(e.target.value)}
              placeholder="Paste your resume text here..."
            />
          </label>

          <div className="panel-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={handleSavePastedResume}
              disabled={saving || !pastedResume.trim()}
            >
              Save Pasted Resume
            </button>

            <button
              type="button"
              className="link-btn"
              onClick={() => setShowPreview((prev) => !prev)}
            >
              {showPreview ? 'Hide redacted preview' : 'Preview text sent to Gemini'}
            </button>
          </div>

          {showPreview && (
            <div className="preview-box">
              <p className="preview-label">
                Exact sanitized resume text sent to Gemini (name, email, phone, address, LinkedIn,
                GitHub &amp; portfolio links removed):
              </p>
              <pre className="preview-pre">
                {profile?.sanitizedPreview || '(No resume uploaded yet.)'}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
