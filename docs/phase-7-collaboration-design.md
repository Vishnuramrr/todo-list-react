# Collaboration design — review only, not activated

No shared workspaces, invitations, assignments or comments have been activated.
The existing project stores are local; public.tasks remains private to its owner.
There is no fake shared data, invitation sender or UI-only permission system.
No Supabase migration has been applied or authored as ready-to-run DDL.

Repository inspection found the existing task-details migration and private
Supabase authentication/task integration. That is not a live database inspection.
`supabase/inspect-phase7-collaboration.sql` is a read-only catalog query prepared
for the developer to run when desired. It reports existing equivalent tables,
columns, RLS, constraints, indexes, client grants and triggers without reading
task content or changing any schema. Its results are required before migration
SQL can safely choose whether to extend an existing equivalent or create tables.

## Proposed boundary

Personal projects, habits, calendar events, journals, focus records, plans and
progress remain private/local. Collaboration receives separate workspace-scoped
records. Existing private task ownership/RLS will not be broadened. Sharing a
private task would require an explicit copy into a shared record, not granting
members access to the original personal table. No automatic data migration or
upload of local projects, notes or attachments is proposed.

Proposed entities (names provisional until catalog review):

- Workspace: UUID, name, creator and version timestamps.
- Membership: workspace/user composite key, role, acceptance state, audit dates.
- Shared project/task: workspace ID, project relationship, assignee membership,
  status, timestamps and an optimistic concurrency version.
- Comments: workspace/task references, author, plain-text content and version.
- Invitations: workspace, normalized recipient identity, invited role, token hash,
  expiry, accepted/revoked state; token issuance/acceptance through trusted backend.

Invitation tokens must be random, stored as hashes and verified server-side with
the signed-in recipient. No frontend access to auth.users or service-role keys.
Do not send an invitation or email as part of development/testing without the
developer's explicit instruction.

## Authorization matrix to implement and test

| Operation | Owner | Admin | Editor | Viewer |
| --- | --- | --- | --- | --- |
| Read accepted workspace/project/task/comment data | Yes | Yes | Yes | Yes |
| Create/edit shared projects and tasks | Yes | Yes | Yes | No |
| Add own comments | Yes | Yes | Yes | No |
| Edit/delete another user's comment | Yes | Yes | No | No |
| Invite/remove non-owner members | Yes | Yes, within allowed roles | No | No |
| Grant/revoke owner/admin privileges | Owner-controlled | No | No | No |
| Transfer ownership/delete workspace | Owner-controlled | No | No | No |

This matrix is a proposal, not an implemented security guarantee. Membership
acceptance, workspace scope and old/new ownership must be checked in database
policies or narrowly scoped transactional backend/RPC operations, never just UI
visibility. Privileged functions require fixed search paths and explicit actor
checks. The last owner cannot be removed or demoted. Assignee and project/comment
foreign keys must be constrained to the same workspace. Anonymous clients get no
private workspace read/write access. Restrict grants as well as RLS policies.

## Offline and conflict requirements

Collaboration must have its own outbox/cache, separate from existing task and
habit queues. All operations carry stable IDs and expected server versions.
Server permissions are rechecked at upload time; membership revocation cannot
be bypassed with an offline queue. Denied/conflicting local edits are preserved
for review rather than silently discarded or uploaded to another workspace.
No realtime subscription will be treated as an authorization boundary.

## Required sequence before activation

1. Review the read-only catalog result and settle role/invitation rules.
2. Prepare additive SQL with strict preflight checks, RLS, indexes, scoped
   relationships and rollback/verification guidance.
3. Get explicit approval before applying SQL; the current approval excludes it.
4. Verify two real account sign-ins, anonymous denial, cross-workspace isolation,
   role escalation denial, last-owner protection, invitation misuse, version
   conflicts and revoked-member offline retries on a non-production environment.
5. Only then enable invitation/sharing/assignment/comment controls.

MySpace has no AI backend. Collaboration still requires its own authentication, permissions and database approval.
