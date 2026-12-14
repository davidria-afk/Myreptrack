# Database schema (proposed logical model)
All IDs UUID; timestamps UTC; owner_id references auth.users where applicable; FK/indexes and RLS on every exposed table. Numeric weights kg, lengths cm, explicit weight mode; preserve historical snapshots. SQL migrations to be reviewed before application.
| Table | Key fields / relations |
|---|---|
| profiles | user_id PK, display_name, age/birth date, height_cm |
| user_settings | user_id PK, locale, theme, default_sets/reps/rest |
| user_roles | user_id, role; server managed |
| invitations | email, token hash/status/expiry, invited_by |
| exercises | id, owner_id nullable for shared, name, primary_muscle, equipment, weight_mode, instructions, archived_at |
| exercise_photos | exercise_id, owner_id, object_key; one active photo |
| user_exercise_settings | user_id, exercise_id, machine_settings, notes |
| exercise_favorites | user_id, exercise_id unique |
| exercise_proposals | exercise_id, proposer_id, status, approved_by |
| workout_plans | id, owner_id, name, description, template flag |
| workout_plan_exercises | plan_id, exercise_id, position, target_sets, reps_min/max |
| workout_sessions | id, owner_id, started_at, ended_at, status, deleted_at, revision |
| workout_session_exercises | session_id, exercise_id, position, name/weight_mode/target snapshots |
| workout_sets | session_exercise_id, position, weight, reps, completed_at, revision |
| body_measurements | owner_id, measured_at, source, external_id, weight, fat_pct, muscle_kg, circumferences |
| body_photos | owner_id, captured_at, category, object_key |
| body_goals | owner_id, metric, target, target_date |
| withings_connections | owner_id, encrypted token reference, connected_at, cursor; server only |
| measurement_reminders | owner_id, cadence, last_ack |
| sync_metadata | owner_id, operation_id unique, revision, tombstone |
| audit_logs | actor, action, target, timestamp; no sensitive payload |
| integration_logs | owner_id, status, timestamp, sanitized error |
Derive statistics from completed non-deleted sets; no duplicate sync writes. Restrict child access through owner-consistent parent FKs/policies. Historical data unaffected by plan edits or exercise archival. Account deletion cascade/anonymization and backup expiry documented. Exact unilateral, assisted and bodyweight volume/PR semantics pending validation.
