use anyhow::Result;
use chrono::Utc;
use good_lp::{constraint, microlp, variables, Expression, Solution, SolverModel};
use uuid::Uuid;

use crate::models::{AllocationEntry, AllocationRunResponse};

#[derive(Debug, Clone)]
pub struct ZoneAllocationInput {
    pub zone_id: String,
    pub zone_name: String,
    pub requested_demand: f64,
    pub priority_weight: f64,
    pub min_service_requirement: f64,
}

/// Deterministic constrained LP water allocation solver using `good_lp` (microlp).
/// Objective: minimise sum_i w_i * (demand_i - allocated_i)
/// Subject to:
///   sum_i allocated_i <= available_supply
///   0 <= allocated_i <= demand_i
///   allocated_i >= min(min_service_requirement_i, demand_i) (or soft-slack emergency fallback when total min > supply)
pub fn solve_water_allocation(
    available_supply: f64,
    inputs: &[ZoneAllocationInput],
) -> Result<AllocationRunResponse> {
    let supply = available_supply.max(0.0);
    let run_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    let total_demand: f64 = inputs.iter().map(|z| z.requested_demand.max(0.0)).sum();
    let effective_mins: Vec<f64> = inputs
        .iter()
        .map(|z| z.min_service_requirement.max(0.0).min(z.requested_demand.max(0.0)))
        .collect();
    let total_min_required: f64 = effective_mins.iter().sum();
    let min_feasible = supply + 1e-6 >= total_min_required;

    // Naive proportional baseline (before optimisation)
    let prop_ratio = if total_demand > 1e-6 {
        (supply / total_demand).min(1.0)
    } else {
        1.0
    };

    let mut vars = variables!();
    let mut alloc_vars = Vec::with_capacity(inputs.len());
    let mut slack_vars = Vec::with_capacity(inputs.len());

    for (idx, z) in inputs.iter().enumerate() {
        let demand = z.requested_demand.max(0.0);
        let floor = if min_feasible { effective_mins[idx] } else { 0.0 };
        let a = vars.add(good_lp::variable().min(floor).max(demand));
        alloc_vars.push(a);

        // Slack on minimum essential service only used if total minimum exceeds supply
        let s = vars.add(good_lp::variable().min(0.0).max(effective_mins[idx]));
        slack_vars.push(s);
    }

    // Objective: minimize weighted unmet demand + large penalty on essential service slack
    let mut objective = Expression::from(0.0);
    for (idx, z) in inputs.iter().enumerate() {
        let demand = z.requested_demand.max(0.0);
        let w = z.priority_weight.max(0.01);
        objective += w * (demand - alloc_vars[idx]);
        if !min_feasible {
            // 1000x penalty ensures essential minimums are protected first by priority
            objective += (1000.0 * w) * slack_vars[idx];
        }
    }

    let mut model = vars.minimise(objective).using(microlp);

    // Total allocation constraint: sum(allocated) <= available_supply
    let total_alloc_expr: Expression = alloc_vars.iter().copied().sum();
    model = model.with(constraint!(total_alloc_expr <= supply));

    // Essential minimum service constraint (with slack if strictly infeasible)
    if !min_feasible {
        for (idx, min_req) in effective_mins.iter().enumerate() {
            model = model.with(constraint!(alloc_vars[idx] + slack_vars[idx] >= *min_req));
        }
    }

    let solution = model
        .solve()
        .map_err(|e| anyhow::anyhow!("LP solver failed: {e:?}"))?;

    let mut entries = Vec::with_capacity(inputs.len());
    let mut total_allocated = 0.0;
    let mut total_unmet = 0.0;
    let mut baseline_total_unmet = 0.0;
    let mut weighted_unmet_before = 0.0;
    let mut weighted_unmet_after = 0.0;

    for (idx, z) in inputs.iter().enumerate() {
        let demand = z.requested_demand.max(0.0);
        let raw_alloc = solution.value(alloc_vars[idx]).clamp(0.0, demand);
        let alloc = (raw_alloc * 100.0).round() / 100.0;
        let unmet = ((demand - alloc).max(0.0) * 100.0).round() / 100.0;

        let baseline = ((demand * prop_ratio) * 100.0).round() / 100.0;
        let baseline_unmet = ((demand - baseline).max(0.0) * 100.0).round() / 100.0;

        total_allocated += alloc;
        total_unmet += unmet;
        baseline_total_unmet += baseline_unmet;
        weighted_unmet_before += z.priority_weight * baseline_unmet;
        weighted_unmet_after += z.priority_weight * unmet;

        let coverage_pct = if demand > 1e-6 {
            ((alloc / demand) * 100.0).min(100.0)
        } else {
            100.0
        };

        let min_req = effective_mins[idx];
        let notes = if unmet < 0.05 {
            "Full forecast demand satisfied under LP constraint.".to_string()
        } else if alloc + 0.05 >= min_req && min_feasible {
            format!(
                "Shortfall absorbed by priority ({:.2}); essential floor ({:.1} m3/hr) protected.",
                z.priority_weight, min_req
            )
        } else if !min_feasible {
            format!(
                "Severe supply deficit: available supply ({:.1} m3/hr) below combined minimum essential floor ({:.1} m3/hr).",
                supply, total_min_required
            )
        } else {
            "Constrained allocation applied.".to_string()
        };

        entries.push(AllocationEntry {
            id: (idx as i64) + 1,
            run_id: run_id.clone(),
            zone_id: z.zone_id.clone(),
            zone_name: Some(z.zone_name.clone()),
            available_supply: (supply * 100.0).round() / 100.0,
            requested_demand: (demand * 100.0).round() / 100.0,
            baseline_proportional_supply: baseline,
            allocated_supply: alloc,
            unmet_demand: unmet,
            baseline_unmet_demand: baseline_unmet,
            priority_weight: z.priority_weight,
            min_service_requirement: z.min_service_requirement,
            coverage_pct: (coverage_pct * 10.0).round() / 10.0,
            notes,
            created_at: now.clone(),
        });
    }

    let solver_status = if !min_feasible {
        "optimal_emergency_relaxed_floor".to_string()
    } else if total_unmet > 0.05 {
        "optimal_constrained_shortage".to_string()
    } else {
        "optimal_surplus".to_string()
    };

    let explanation = if total_unmet <= 0.05 {
        format!(
            "Available supply ({:.1} m3/hr) covers total predicted demand ({:.1} m3/hr). All {} zones receive 100% of requested demand.",
            supply, total_demand, inputs.len()
        )
    } else if min_feasible {
        format!(
            "Supply deficit of {:.1} m3/hr detected ({:.1} m3/hr available vs {:.1} m3/hr demand). Deterministic LP protected all minimum essential requirements ({:.1} m3/hr) and reduced weighted unmet demand from {:.1} (proportional baseline) to {:.1}.",
            total_unmet, supply, total_demand, total_min_required, weighted_unmet_before, weighted_unmet_after
        )
    } else {
        format!(
            "Critical emergency deficit: available supply ({:.1} m3/hr) is below aggregate essential minimum ({:.1} m3/hr). Solver prioritized highest-weight zones (civic/residential) to minimize weighted essential shortfall.",
            supply, total_min_required
        )
    };

    Ok(AllocationRunResponse {
        run_id,
        available_supply: (supply * 100.0).round() / 100.0,
        total_requested_demand: (total_demand * 100.0).round() / 100.0,
        total_allocated_supply: (total_allocated * 100.0).round() / 100.0,
        total_unmet_demand: (total_unmet * 100.0).round() / 100.0,
        baseline_total_unmet_demand: (baseline_total_unmet * 100.0).round() / 100.0,
        weighted_unmet_before: (weighted_unmet_before * 100.0).round() / 100.0,
        weighted_unmet_after: (weighted_unmet_after * 100.0).round() / 100.0,
        solver_status,
        minimum_service_feasible: min_feasible,
        explanation,
        allocations: entries,
        is_synthetic: true,
        created_at: now,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_inputs() -> Vec<ZoneAllocationInput> {
        vec![
            ZoneAllocationInput {
                zone_id: "zone-a".into(),
                zone_name: "Zone A".into(),
                requested_demand: 200.0,
                priority_weight: 0.85,
                min_service_requirement: 85.0,
            },
            ZoneAllocationInput {
                zone_id: "zone-b".into(),
                zone_name: "Zone B".into(),
                requested_demand: 220.0,
                priority_weight: 0.65,
                min_service_requirement: 70.0,
            },
            ZoneAllocationInput {
                zone_id: "zone-c".into(),
                zone_name: "Zone C".into(),
                requested_demand: 120.0,
                priority_weight: 0.75,
                min_service_requirement: 55.0,
            },
            ZoneAllocationInput {
                zone_id: "zone-d".into(),
                zone_name: "Zone D".into(),
                requested_demand: 90.0,
                priority_weight: 1.00,
                min_service_requirement: 60.0,
            },
        ]
    }

    #[test]
    fn surplus_satisfies_all_demand() {
        let res = solve_water_allocation(800.0, &sample_inputs()).unwrap();
        assert_eq!(res.solver_status, "optimal_surplus");
        assert!(res.total_unmet_demand < 0.01);
        assert!((res.total_allocated_supply - 630.0).abs() < 0.1);
    }

    #[test]
    fn shortage_respects_supply_cap_and_minimum_floors() {
        let res = solve_water_allocation(420.0, &sample_inputs()).unwrap();
        assert_eq!(res.solver_status, "optimal_constrained_shortage");
        assert!(res.minimum_service_feasible);
        assert!(res.total_allocated_supply <= 420.01);
        for a in &res.allocations {
            assert!(a.allocated_supply >= a.min_service_requirement - 0.05);
            assert!(a.allocated_supply <= a.requested_demand + 0.05);
        }
        // Highest priority Zone D should be fully satisfied first
        let zd = res.allocations.iter().find(|z| z.zone_id == "zone-d").unwrap();
        assert!((zd.allocated_supply - 90.0).abs() < 0.1);
        // Weighted unmet must be <= proportional baseline
        assert!(res.weighted_unmet_after <= res.weighted_unmet_before + 0.01);
    }

    #[test]
    fn extreme_shortage_handles_infeasible_minimums_safely() {
        let res = solve_water_allocation(150.0, &sample_inputs()).unwrap();
        assert_eq!(res.solver_status, "optimal_emergency_relaxed_floor");
        assert!(!res.minimum_service_feasible);
        assert!(res.total_allocated_supply <= 150.05);
        for a in &res.allocations {
            assert!(a.allocated_supply >= -0.001);
            assert!(a.allocated_supply <= a.requested_demand + 0.01);
        }
    }
}
