-- FAIR-FOOD Engine Schema 01: Singleton engine_config table.
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions -> views -> seed.
-- Zero dependency on Person A core tables; attaches updated_at trigger when public.set_updated_at() exists.

CREATE TABLE IF NOT EXISTS engine_config (
    id INTEGER PRIMARY KEY DEFAULT 1,

    -- Batch lifecycle timers (minutes)
    request_window_minutes INTEGER NOT NULL DEFAULT 10,
    confirmation_ttl_minutes INTEGER NOT NULL DEFAULT 5,
    handover_buffer_minutes INTEGER NOT NULL DEFAULT 10,

    -- Priority scoring weights (relative; sum must be strictly positive)
    weight_urgency DOUBLE PRECISION NOT NULL DEFAULT 0.25,
    weight_demand DOUBLE PRECISION NOT NULL DEFAULT 0.20,
    weight_fairness DOUBLE PRECISION NOT NULL DEFAULT 0.20,
    weight_travel DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    weight_quality DOUBLE PRECISION NOT NULL DEFAULT 0.10,
    weight_reliability DOUBLE PRECISION NOT NULL DEFAULT 0.10,

    -- CP-SAT optimizer & pickup sizing parameters
    split_penalty_k DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    logistics_weight_mu DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    min_pickup_base_meals INTEGER NOT NULL DEFAULT 10,

    -- Rolling exponentially decayed fairness parameters
    fairness_window_days INTEGER NOT NULL DEFAULT 14,
    fairness_decay_half_life_days DOUBLE PRECISION NOT NULL DEFAULT 7.0,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Singleton enforcement
    CONSTRAINT chk_engine_config_singleton CHECK (id = 1),

    -- Positive duration and sizing invariants
    CONSTRAINT chk_engine_config_request_window_pos CHECK (request_window_minutes > 0),
    CONSTRAINT chk_engine_config_confirm_ttl_pos CHECK (confirmation_ttl_minutes > 0),
    CONSTRAINT chk_engine_config_handover_buffer_pos CHECK (handover_buffer_minutes > 0),
    CONSTRAINT chk_engine_config_min_pickup_pos CHECK (min_pickup_base_meals > 0),
    CONSTRAINT chk_engine_config_fairness_window_pos CHECK (fairness_window_days > 0),
    CONSTRAINT chk_engine_config_decay_half_life_pos CHECK (fairness_decay_half_life_days > 0),

    -- Non-negative weights and optimizer penalties
    CONSTRAINT chk_engine_config_weight_urgency_nn CHECK (weight_urgency >= 0),
    CONSTRAINT chk_engine_config_weight_demand_nn CHECK (weight_demand >= 0),
    CONSTRAINT chk_engine_config_weight_fairness_nn CHECK (weight_fairness >= 0),
    CONSTRAINT chk_engine_config_weight_travel_nn CHECK (weight_travel >= 0),
    CONSTRAINT chk_engine_config_weight_quality_nn CHECK (weight_quality >= 0),
    CONSTRAINT chk_engine_config_weight_reliability_nn CHECK (weight_reliability >= 0),
    CONSTRAINT chk_engine_config_split_penalty_nn CHECK (split_penalty_k >= 0),
    CONSTRAINT chk_engine_config_logistics_mu_nn CHECK (logistics_weight_mu >= 0),

    -- At least one priority weight must be positive so normalization never divides by zero
    CONSTRAINT chk_engine_config_weights_sum_pos CHECK (
        (
            weight_urgency
            + weight_demand
            + weight_fairness
            + weight_travel
            + weight_quality
            + weight_reliability
        ) > 0
    )
);

COMMENT ON TABLE engine_config IS
    'Singleton (id = 1) runtime configuration for FAIR-FOOD timers, priority weights, CP-SAT penalties, and decayed fairness windows.';
COMMENT ON COLUMN engine_config.split_penalty_k IS
    'Fixed penalty applied per additional taker split in the OR-Tools CP-SAT multi-taker objective.';
COMMENT ON COLUMN engine_config.logistics_weight_mu IS
    'Weight multiplier scaling travel/logistics cost inside the CP-SAT allocation objective.';
COMMENT ON COLUMN engine_config.fairness_decay_half_life_days IS
    'Exponential decay half-life in days used in POWER(0.5, age_days / fairness_decay_half_life_days).';

-- Seed default singleton configuration idempotently
INSERT INTO engine_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Attach shared updated_at trigger only if Person A has defined public.set_updated_at().
DO $$
BEGIN
    IF to_regprocedure('public.set_updated_at()') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM pg_trigger
            WHERE tgname = 'trg_engine_config_set_updated_at'
              AND tgrelid = 'engine_config'::regclass
        ) THEN
            CREATE TRIGGER trg_engine_config_set_updated_at
                BEFORE UPDATE ON engine_config
                FOR EACH ROW
                EXECUTE FUNCTION public.set_updated_at();
        END IF;
    END IF;
END
$$;
