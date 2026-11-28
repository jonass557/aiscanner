import mongoose from 'mongoose';
import { asyncHandler, ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import Plan from '../models/Plan.js';
import { listAllPlans, DEFAULT_PLANS } from '../services/planService.js';
import { logAdmin } from '../services/logService.js';

const findPlanFlexible = async (rawId) => {
  const clean = String(rawId || '').trim();
  const or = [{ id: clean }, { id: clean.toLowerCase() }];
  if (mongoose.isValidObjectId(clean)) {
    or.push({ _id: clean });
  }
  or.push({ id: new RegExp(`^${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  return Plan.findOne({ $or: or });
};

/**
 * Admin plan management — full CRUD over database-backed subscription plans,
 * including enable/disable and free-trial configuration.
 */

const PLAN_FIELDS = ['name', 'price', 'currency', 'scansPerMonth', 'features', 'isActive', 'order'];

/** GET /admin/plans — all plans, including inactive. */
export const listPlans = asyncHandler(async (req, res) => {
  const plans = await listAllPlans();
  return sendSuccess(res, { data: { plans } });
});

/** POST /admin/plans — create a plan. */
export const createPlan = asyncHandler(async (req, res) => {
  const { id } = req.body;
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    throw ApiError.badRequest('A lowercase slug id is required (letters, digits, dashes).');
  }
  const exists = await Plan.findOne({ id });
  if (exists) throw ApiError.conflict('A plan with this id already exists.');

  const plan = await Plan.create({
    id,
    name: req.body.name || id,
    price: req.body.price ?? 0,
    currency: req.body.currency || 'USD',
    scansPerMonth: req.body.scansPerMonth ?? -1,
    features: Array.isArray(req.body.features) ? req.body.features : [],
    isActive: req.body.isActive ?? true,
    trial: {
      enabled: req.body.trial?.enabled ?? false,
      days: req.body.trial?.days ?? 7,
    },
    promo: {
      enabled: Boolean(req.body.promo?.enabled),
      price: Math.max(0, Number(req.body.promo?.price) || 0),
      durationMonths: Math.max(1, Number(req.body.promo?.durationMonths) || 1),
      description: String(req.body.promo?.description || ''),
    },
    order: req.body.order ?? 0,
  });

  await logAdmin('create_plan', { message: `Admin created plan ${id}`, userId: req.user._id, metadata: { planId: id } });
  return sendSuccess(res, { statusCode: 201, message: 'Plan created.', data: { plan } });
});

/** PATCH /admin/plans/:id — update a plan (price, scans, features, trial, isActive…). */
export const updatePlan = asyncHandler(async (req, res) => {
  let plan = await findPlanFlexible(req.params.id);
  if (!plan) {
    const def = DEFAULT_PLANS.find((p) => p.id.toLowerCase() === String(req.params.id).trim().toLowerCase());
    if (!def) throw ApiError.notFound('Plan not found.');
    plan = await Plan.create(def);
  }

  for (const field of PLAN_FIELDS) {
    if (req.body[field] !== undefined) plan[field] = req.body[field];
  }
  if (req.body.trial !== undefined) {
    if (!plan.trial) plan.trial = {};
    if (req.body.trial.enabled !== undefined) plan.trial.enabled = Boolean(req.body.trial.enabled);
    if (req.body.trial.days !== undefined) plan.trial.days = Math.max(0, Number(req.body.trial.days) || 0);
  }
  if (req.body.promo !== undefined) {
    if (!plan.promo) plan.promo = {};
    if (req.body.promo.enabled !== undefined) plan.promo.enabled = Boolean(req.body.promo.enabled);
    if (req.body.promo.price !== undefined) plan.promo.price = Math.max(0, Number(req.body.promo.price) || 0);
    if (req.body.promo.durationMonths !== undefined) plan.promo.durationMonths = Math.max(1, Number(req.body.promo.durationMonths) || 1);
    if (req.body.promo.description !== undefined) plan.promo.description = String(req.body.promo.description || '');
  }

  await plan.save();
  await logAdmin('update_plan', { message: `Admin updated plan ${plan.id}`, userId: req.user._id, metadata: { planId: plan.id, changes: req.body } });
  return sendSuccess(res, { message: 'Plan updated.', data: { plan } });
});

/** POST /admin/plans/:id/toggle — enable/disable a plan. */
export const togglePlan = asyncHandler(async (req, res) => {
  let plan = await findPlanFlexible(req.params.id);
  if (!plan) {
    const def = DEFAULT_PLANS.find((p) => p.id.toLowerCase() === String(req.params.id).trim().toLowerCase());
    if (!def) throw ApiError.notFound('Plan not found.');
    plan = await Plan.create({ ...def, isActive: false });
  } else {
    const nextActive = !Boolean(plan.isActive);
    plan = await Plan.findByIdAndUpdate(plan._id, { $set: { isActive: nextActive } }, { new: true });
  }
  await logAdmin('toggle_plan', { message: `Admin ${plan.isActive ? 'enabled' : 'disabled'} plan ${plan.id}`, userId: req.user._id, metadata: { planId: plan.id, isActive: plan.isActive } });
  return sendSuccess(res, { message: `Plan ${plan.isActive ? 'enabled' : 'disabled'}.`, data: { plan } });
});

/** DELETE /admin/plans/:id — delete a plan. */
export const deletePlan = asyncHandler(async (req, res) => {
  const plan = await findPlanFlexible(req.params.id);
  if (!plan) throw ApiError.notFound('Plan not found.');
  await plan.deleteOne();
  await logAdmin('delete_plan', { message: `Admin deleted plan ${plan.id}`, userId: req.user._id, metadata: { planId: plan.id } });
  return sendSuccess(res, { message: 'Plan deleted.' });
});
