import { supabase } from '../lib/supabase'

export function updateProfile(targetProfileId, newRole, newVerificationStatus) {
  return supabase.rpc('admin_update_profile', {
    target_profile_id: targetProfileId,
    new_role: newRole,
    new_verification_status: newVerificationStatus,
  })
}

export function deleteRejectedApplicant(targetId) {
  return supabase.rpc('delete_rejected_applicant', { target_id: targetId })
}

export function assignIssue(targetIssueId, targetStaffId, newStatus) {
  return supabase.rpc('admin_assign_issue', {
    target_issue_id: targetIssueId,
    target_staff_id: targetStaffId,
    new_status: newStatus,
  })
}

export function resubmitProof(newProofPath) {
  return supabase.rpc('resubmit_proof', { new_proof_path: newProofPath })
}
