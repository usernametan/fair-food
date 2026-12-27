"""Admin Control Center business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from sqlalchemy.orm import Session

from dtos.admin_dtos import (
    AdminAllocationDetail,
    AdminBatchDetail,
    AdminIssueItem,
    AdminKpis,
    AdminLiveResponse,
    AdminProviderSummary,
    AdminRequestDetail,
    AdminTakerSummary,
    EngineConfigResponse,
)
from models import Allocation, AllocationStatus, BatchStatus, FoodBatch
from repo import allocation_repo, batch_repo, engine_repo, user_repo


def _serialize_admin_allocation(db: Session, alloc: Allocation) -> AdminAllocationDetail:
    taker = user_repo.get_taker_by_id(db, alloc.taker_id)
    return AdminAllocationDetail(
        id=alloc.id,
        batch_id=alloc.batch_id,
        request_id=alloc.request_id,
        taker_id=alloc.taker_id,
        taker_organization=taker.organization_name if taker else "",
        allocated_meals=alloc.allocated_meals,
        pickup_code=alloc.pickup_code,
        status=alloc.status,
        is_manual_override=alloc.is_manual_override,
        priority_score=alloc.priority_score,
        score_breakdown_json=alloc.score_breakdown_json,
        distance_km=alloc.distance_km,
        eta_minutes=alloc.eta_minutes,
        confirm_expires_at=alloc.confirm_expires_at,
        confirmed_at=alloc.confirmed_at,
        collected_at=alloc.collected_at,
        collected_meals=alloc.collected_meals,
        distributed_meals=alloc.distributed_meals,
        failure_reason=alloc.failure_reason,
        avoidable_taker_failure=alloc.avoidable_taker_failure,
        created_at=alloc.created_at,
    )


def _serialize_admin_batch(db: Session, batch: FoodBatch) -> AdminBatchDetail:
    provider = user_repo.get_provider_by_id(db, batch.provider_id)
    reqs = batch_repo.list_requests_for_batch(db, batch.id)
    req_details: list[AdminRequestDetail] = []
    for req in reqs:
        taker = user_repo.get_taker_by_id(db, req.taker_id)
        req_details.append(
            AdminRequestDetail(
                id=req.id,
                batch_id=req.batch_id,
                taker_id=req.taker_id,
                taker_organization=taker.organization_name if taker else "",
                requested_meals=req.requested_meals,
                urgency_level=req.urgency_level,
                needed_by=req.needed_by,
                notes=req.notes,
                status=req.status,
                created_at=req.created_at,
            )
        )

    allocs = allocation_repo.list_allocations_for_batch(db, batch.id)
    return AdminBatchDetail(
        id=batch.id,
        provider_id=batch.provider_id,
        provider_organization=provider.organization_name if provider else "",
        title=batch.title,
        category=batch.category,
        dietary_type=batch.dietary_type,
        total_quantity=batch.total_quantity,
        remaining_quantity=batch.remaining_quantity,
        prepared_at=batch.prepared_at,
        pickup_end=batch.pickup_end,
        request_window_ends_at=batch.request_window_ends_at,
        pickup_address=batch.pickup_address,
        safety_confirmed=batch.safety_confirmed,
        auto_allocate_paused=batch.auto_allocate_paused,
        status=batch.status,
        created_at=batch.created_at,
        requests=req_details,
        allocations=[_serialize_admin_allocation(db, a) for a in allocs],
    )


def admin_get_live(db: Session) -> AdminLiveResponse:
    config = engine_repo.get_or_create_engine_config(db)
    db.commit()

    batches = batch_repo.list_all_batches(db)
    all_allocs = allocation_repo.list_all_allocations(db)
    providers = user_repo.list_all_providers(db)
    takers = user_repo.list_all_takers(db)
    issues = engine_repo.list_reported_issues(db)

    kpis = AdminKpis(
        total_batches=len(batches),
        open_batches=sum(1 for b in batches if b.status == BatchStatus.open),
        active_allocations=sum(
            1
            for a in all_allocs
            if a.status
            in (AllocationStatus.awaiting_confirmation, AllocationStatus.confirmed)
        ),
        completed_allocations=sum(
            1 for a in all_allocs if a.status == AllocationStatus.collected
        ),
        total_meals_allocated=sum(
            a.allocated_meals
            for a in all_allocs
            if a.status in allocation_repo.ACTIVE_ALLOCATION_STATUSES
        ),
        total_meals_collected=sum(
            a.collected_meals or 0
            for a in all_allocs
            if a.status == AllocationStatus.collected
        ),
        reported_issues_count=len(issues),
    )

    provider_summaries: list[AdminProviderSummary] = []
    for p in providers:
        user = user_repo.get_user_by_id(db, p.user_id)
        provider_summaries.append(
            AdminProviderSummary(
                id=p.id,
                user_id=p.user_id,
                email=user.email if user else "",
                organization_name=p.organization_name,
                provider_type=p.provider_type,
                is_active=user.is_active if user else False,
                quality_score=p.quality_score,
                rating_count=p.rating_count,
                completed_donations=p.completed_donations,
                total_meals_donated=p.total_meals_donated,
            )
        )

    taker_summaries: list[AdminTakerSummary] = []
    for t in takers:
        user = user_repo.get_user_by_id(db, t.user_id)
        taker_summaries.append(
            AdminTakerSummary(
                id=t.id,
                user_id=t.user_id,
                email=user.email if user else "",
                organization_name=t.organization_name,
                taker_type=t.taker_type,
                is_active=user.is_active if user else False,
                is_verified=t.is_verified,
                service_radius_km=t.service_radius_km,
                max_capacity_meals=t.max_capacity_meals,
                reliability_score=t.reliability_score,
                completed_pickups=t.completed_pickups,
                avoidable_failures=t.avoidable_failures,
            )
        )

    issue_items = [
        AdminIssueItem(
            feedback_id=fb.id,
            allocation_id=fb.allocation_id,
            author_id=fb.author_id,
            target_role=fb.target_role,
            comment=fb.comment,
            created_at=fb.created_at,
        )
        for fb in issues
    ]

    return AdminLiveResponse(
        kpis=kpis,
        engine_config=EngineConfigResponse.model_validate(config),
        batches=[_serialize_admin_batch(db, b) for b in batches],
        providers=provider_summaries,
        takers=taker_summaries,
        reported_issues=issue_items,
    )
