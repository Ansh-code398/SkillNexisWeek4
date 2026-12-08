import express from 'express';
import { createHash, randomBytes } from 'node:crypto';
import User from '../models/User.js';
import Organization from '../models/Organization.js';
import OrganizationInvitation from '../models/OrganizationInvitation.js';
import { protect, authorize, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

const idOf = (value) => value?._id || value;
const sameId = (left, right) => String(idOf(left)) === String(idOf(right));
const findMembership = (user, organizationId) =>
  user.memberships.find((membership) => sameId(membership.organization, organizationId));

const ensureMembership = (user, organization = user.organization, role = user.role) => {
  if (!organization) return null;
  const organizationId = idOf(organization);
  let membership = findMembership(user, organizationId);
  if (!membership) {
    membership = { organization: organizationId, role };
    user.memberships.push(membership);
  }
  return membership;
};

const formatUser = (user, org = user.organization) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  organization: org
    ? {
        id: org._id,
        name: org.name,
        slug: org.slug
      }
    : null,
  createdAt: user.createdAt
});

const sendTokenResponse = (user, org, statusCode, res, message = 'Success') => {
  const token = user.getSignedJwtToken();
  return res.status(statusCode).json({
    success: true,
    message,
    token,
    user: formatUser(user, org)
  });
};

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide name, email, and password'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters long'
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'An account with this email already exists'
      });
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: 'member',
      organization: null
    });

    return sendTokenResponse(user, null, 201, res, 'User registered successfully');
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, error: 'Email already exists' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, error: error.message });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Please provide both email and password'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+password')
      .populate('organization', 'name slug');

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    return sendTokenResponse(user, user.organization, 200, res, 'Logged in successfully');
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Create another organization and make its creator an owner.
router.post('/organization', protect, async (req, res) => {
  try {
    const { organization } = req.body;

    if (typeof organization !== 'string' || !organization.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Please provide an organization name'
      });
    }

    const orgName = organization.trim();
    const orgSlug = orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!orgSlug) {
      return res.status(400).json({
        success: false,
        error: 'Organization name must contain letters or numbers'
      });
    }

    const existingOrg = await Organization.findOne({ slug: orgSlug });
    if (existingOrg) {
      return res.status(409).json({
        success: false,
        error: 'This organization already exists. Ask an owner or admin for an invitation.'
      });
    }

    const org = await Organization.create({
      name: orgName,
      slug: orgSlug,
      owner: req.user._id
    });
    ensureMembership(req.user);
    req.user.organization = org._id;
    req.user.role = 'owner';
    ensureMembership(req.user, org._id, 'owner');
    await req.user.save();

    return sendTokenResponse(req.user, org, 201, res, 'Organization created and assigned as owner');
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        error: 'This organization already exists. Ask an owner or admin for an invitation.'
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, error: error.message });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.patch(
  '/organization',
  protect,
  requireOrganization,
  authorize('owner', 'admin'),
  async (req, res) => {
    try {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (!name) {
        return res.status(400).json({ success: false, error: 'Please provide an organization name' });
      }

      const organization = await Organization.findByIdAndUpdate(
        req.user.organization._id,
        { $set: { name } },
        { new: true, runValidators: true }
      ).select('name slug');

      return res.status(200).json({ success: true, data: organization });
    } catch (error) {
      if (error.name === 'ValidationError') {
        return res.status(400).json({ success: false, error: error.message });
      }
      return res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.get('/organizations', protect, async (req, res) => {
  const memberships = req.user.memberships.map((membership) => ({
    organization: membership.organization,
    role: membership.role
  }));
  if (
    req.user.organization &&
    !memberships.some((membership) => sameId(membership.organization, req.user.organization))
  ) {
    memberships.push({ organization: req.user.organization, role: req.user.role });
  }

  return res.status(200).json({
    success: true,
    data: memberships.map(({ organization, role }) => ({
      id: idOf(organization),
      name: organization.name,
      slug: organization.slug,
      role,
      active: sameId(organization, req.user.organization)
    }))
  });
});

router.patch('/organizations/:id/active', protect, async (req, res) => {
  try {
    const membership = findMembership(req.user, req.params.id);
    const isLegacyActiveMembership =
      req.user.organization && sameId(req.user.organization, req.params.id);
    if (!membership && !isLegacyActiveMembership) {
      return res.status(403).json({
        success: false,
        error: 'You do not belong to this organization'
      });
    }

    const organization = await Organization.findById(req.params.id).select('name slug');
    if (!organization) {
      return res.status(404).json({ success: false, error: 'Organization not found' });
    }

    req.user.organization = organization._id;
    req.user.role = membership?.role || req.user.role;
    ensureMembership(req.user, organization._id, req.user.role);
    await req.user.save();
    return sendTokenResponse(req.user, organization, 200, res, 'Active organization changed');
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid organization ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.post(
  '/invitations',
  protect,
  requireOrganization,
  authorize('owner', 'admin'),
  async (req, res) => {
    try {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const role = req.body.role || 'member';
      if (!email || !/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/.test(email)) {
        return res.status(400).json({ success: false, error: 'Please provide a valid email address' });
      }
      if (!['admin', 'manager', 'member'].includes(role)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid invitation role. Allowed roles: admin, manager, member'
        });
      }
      if (req.user.role !== 'owner' && role === 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Only the organization owner can invite an admin'
        });
      }

      const existingUser = await User.findOne({
        email,
        $or: [
          { organization: req.user.organization._id },
          { 'memberships.organization': req.user.organization._id }
        ]
      }).select('_id');
      if (existingUser) {
        return res.status(409).json({
          success: false,
          error: 'This user is already a member of your organization'
        });
      }

      const token = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await OrganizationInvitation.create({
        email,
        organization: req.user.organization._id,
        role,
        invitedBy: req.user._id,
        tokenHash,
        expiresAt
      });

      return res.status(201).json({
        success: true,
        data: { token, email, role, expiresAt }
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.post('/invitations/accept', protect, async (req, res) => {
  try {
    const { token } = req.body;
    if (typeof token !== 'string' || !token) {
      return res.status(400).json({ success: false, error: 'Invitation token is required' });
    }
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const invitation = await OrganizationInvitation.findOne({
      tokenHash,
      email: req.user.email,
      acceptedAt: null,
      expiresAt: { $gt: new Date() }
    });
    if (!invitation) {
      return res.status(404).json({
        success: false,
        error: 'Invitation is invalid, expired, already used, or for a different email address'
      });
    }

    const organization = await Organization.findById(invitation.organization);
    if (!organization) {
      return res.status(404).json({ success: false, error: 'Invited organization no longer exists' });
    }
    if (
      findMembership(req.user, organization._id) ||
      (req.user.organization && sameId(req.user.organization, organization._id))
    ) {
      return res.status(409).json({
        success: false,
        error: 'You already belong to this organization'
      });
    }

    const claimedInvitation = await OrganizationInvitation.findOneAndUpdate(
      {
        _id: invitation._id,
        acceptedAt: null,
        expiresAt: { $gt: new Date() }
      },
      { $set: { acceptedAt: new Date(), acceptedBy: req.user._id } },
      { new: true }
    );
    if (!claimedInvitation) {
      return res.status(409).json({ success: false, error: 'This invitation has already been used' });
    }

    try {
      ensureMembership(req.user);
      req.user.memberships.push({
        organization: organization._id,
        role: claimedInvitation.role
      });
      req.user.organization = organization._id;
      req.user.role = claimedInvitation.role;
      await req.user.save();
    } catch (error) {
      await OrganizationInvitation.updateOne(
        { _id: claimedInvitation._id, acceptedBy: req.user._id },
        { $set: { acceptedAt: null, acceptedBy: null } }
      );
      throw error;
    }

    return sendTokenResponse(req.user, organization, 200, res, 'Invitation accepted');
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/me', protect, async (req, res) => {
  return res.status(200).json({
    success: true,
    data: formatUser(req.user)
  });
});

// Owner & Admin: list users within the same organization
router.get('/users', protect, requireOrganization, authorize('owner', 'admin'), async (req, res) => {
  try {
    const organizationId = req.user.organization._id;
    const users = await User.find({
      $or: [
        { organization: organizationId },
        { 'memberships.organization': organizationId }
      ]
    })
      .select('-password')
      .sort({ createdAt: 1 });
    const data = users.map((user) => {
      const membership = findMembership(user, organizationId);
      return {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: membership?.role || user.role,
        createdAt: user.createdAt
      };
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Owner & Admin: promote/change user role within the same organization
router.patch('/users/:id/role', protect, requireOrganization, authorize('owner', 'admin'), async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin', 'manager', 'member'].includes(role)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role. Allowed roles: admin, manager, member'
      });
    }

    const organizationId = req.user.organization._id;
    const targetUser = await User.findOne({
      _id: req.params.id,
      $or: [
        { organization: organizationId },
        { 'memberships.organization': organizationId }
      ]
    }).select('-password').populate('memberships.organization', 'name slug');

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        error: 'User not found in your organization'
      });
    }

    const membership = findMembership(targetUser, organizationId);
    const targetRole = membership?.role || targetUser.role;
    if (!membership && targetUser.organization && sameId(targetUser.organization, organizationId)) {
      ensureMembership(targetUser, organizationId, targetUser.role);
    }

    if (targetRole === 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Cannot modify the organization owner role'
      });
    }

    if (req.user.role !== 'owner' && (role === 'admin' || targetRole === 'admin')) {
      return res.status(403).json({
        success: false,
        error: 'Only the organization owner can assign or modify admin roles'
      });
    }

    const targetMembership = findMembership(targetUser, organizationId);
    targetMembership.role = role;
    if (targetUser.organization && sameId(targetUser.organization, organizationId)) {
      targetUser.role = role;
    }
    await targetUser.save();

    return res.status(200).json({
      success: true,
      data: { _id: targetUser._id, name: targetUser.name, email: targetUser.email, role }
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid user ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.delete(
  '/users/:id',
  protect,
  requireOrganization,
  authorize('owner', 'admin'),
  async (req, res) => {
    try {
      const organizationId = req.user.organization._id;
      const targetUser = await User.findOne({
        _id: req.params.id,
        $or: [
          { organization: organizationId },
          { 'memberships.organization': organizationId }
        ]
      }).select('-password').populate('memberships.organization', 'name slug');

      if (!targetUser) {
        return res.status(404).json({
          success: false,
          error: 'User not found in your organization'
        });
      }

      const membership = findMembership(targetUser, organizationId);
      const targetRole = membership?.role || targetUser.role;
      if (targetRole === 'owner') {
        return res.status(403).json({
          success: false,
          error: 'The organization owner cannot be removed'
        });
      }
      if (req.user.role !== 'owner' && targetRole === 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Only the organization owner can remove an admin'
        });
      }

      targetUser.memberships = targetUser.memberships.filter(
        (item) => !sameId(item.organization, organizationId)
      );
      if (targetUser.organization && sameId(targetUser.organization, organizationId)) {
        const nextMembership = targetUser.memberships[0];
        targetUser.organization = nextMembership ? idOf(nextMembership.organization) : null;
        targetUser.role = nextMembership?.role || 'member';
      }
      await targetUser.save();

      return res.status(200).json({
        success: true,
        message: 'User removed from organization',
        data: { _id: targetUser._id }
      });
    } catch (error) {
      if (error.name === 'CastError') {
        return res.status(400).json({ success: false, error: 'Invalid user ID' });
      }
      return res.status(500).json({ success: false, error: error.message });
    }
  }
);

export default router;
