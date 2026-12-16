// LogoutConfirmModal.jsx
// Confirmation dialog before signing out of BarangayFix.

export default function LogoutConfirmModal({ isOpen, onConfirm, onCancel }) {
  if (!isOpen) return null

  return (
    <div className="modal-backdrop" onClick={onCancel} style={{ zIndex: 9999 }}>
      <div className="modal-box logout-modal" onClick={(e) => e.stopPropagation()}>
        <div className="logout-modal-icon">🚪</div>
        <h3 className="logout-modal-title">Sign Out of BarangayFix?</h3>
        <p className="logout-modal-desc">
          Are you sure you want to log out? You will need to sign in again to access the portal and track community issues.
        </p>

        <div className="logout-modal-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button logout-confirm-btn"
            onClick={onConfirm}
          >
            Yes, Log out
          </button>
        </div>
      </div>
    </div>
  )
}
