-- FAIR-FOOD Engine Schema (06): composite, partial, and JSONB GIN indexes
-- Owner: Person B (database/schema/engine/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions -> views -> seed.
-- Accelerates audit queries, unread inbox feeds, issue triage, and CP-SAT telemetry replay.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- audit_logs indexes (chronological feed, target history, action filter, JSONB)
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc
    ON public.audit_logs (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_target
    ON public.audit_logs (target_type, target_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created
    ON public.audit_logs (action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
    ON public.audit_logs (actor_id, created_at DESC)
    WHERE actor_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_details_gin
    ON public.audit_logs USING GIN (details_json)
    WHERE details_json IS NOT NULL;

-- ---------------------------------------------------------------------------
-- notifications indexes (fast unread inbox badge & paginated feed)
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
    ON public.notifications (user_id, created_at DESC)
    WHERE is_read = FALSE;

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON public.notifications (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- feedback indexes (admin issue triage & per-allocation role lookups)
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_feedback_reported_issues
    ON public.feedback (created_at DESC, allocation_id)
    WHERE issue_reported = TRUE;

CREATE INDEX IF NOT EXISTS idx_feedback_allocation_role
    ON public.feedback (allocation_id, target_role);

CREATE INDEX IF NOT EXISTS idx_feedback_author_created
    ON public.feedback (author_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- optimization_runs indexes (batch replay history, benchmarking, JSONB GIN)
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_optimization_runs_batch_created
    ON public.optimization_runs (batch_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_optimization_runs_strategy_status
    ON public.optimization_runs (strategy_chosen, solver_status);

CREATE INDEX IF NOT EXISTS idx_optimization_runs_trigger_created
    ON public.optimization_runs (trigger_reason, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_optimization_runs_input_gin
    ON public.optimization_runs USING GIN (input_snapshot_json);

CREATE INDEX IF NOT EXISTS idx_optimization_runs_config_gin
    ON public.optimization_runs USING GIN (config_snapshot_json);
