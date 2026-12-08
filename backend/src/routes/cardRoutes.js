import express from 'express';
import Card from '../models/Card.js';
import List from '../models/List.js';
import { protect, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(protect, requireOrganization);

// Create card (all authenticated roles in same organization)
router.post('/', async (req, res) => {
  try {
    const { title, description, priority, assignee, dueDate, listId, boardId } = req.body;
    if (!title || !title.trim() || !listId || !boardId) {
      return res.status(400).json({
        success: false,
        error: 'Card title, listId, and boardId are required'
      });
    }

    const list = await List.findOne({
      _id: listId,
      board: boardId,
      organization: req.user.organization._id
    });
    if (!list) {
      return res.status(404).json({ success: false, error: 'List not found in your organization' });
    }

    const count = await Card.countDocuments({ list: list._id });
    const card = await Card.create({
      title: title.trim(),
      description: description ? description.trim() : '',
      priority: priority || 'medium',
      assignee: assignee ? assignee.trim() : '',
      dueDate: dueDate || null,
      position: count,
      list: list._id,
      board: list.board,
      organization: req.user.organization._id,
      createdBy: req.user._id
    });

    const populated = await card.populate('createdBy', 'name email role');
    return res.status(201).json({ success: true, data: populated });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ success: false, error: error.message });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Update card details within same organization
router.put('/:id', async (req, res) => {
  try {
    const updateData = { ...req.body };
    delete updateData.createdBy;
    delete updateData.board;
    delete updateData.organization;

    const card = await Card.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization._id },
      { $set: updateData },
      { new: true, runValidators: true }
    ).populate('createdBy', 'name email role');

    if (!card) {
      return res.status(404).json({ success: false, error: 'Card not found' });
    }
    return res.status(200).json({ success: true, data: card });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid card ID' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, error: error.message });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Move card via drag-and-drop within same organization
router.patch('/:id/move', async (req, res) => {
  try {
    const { targetListId, targetPosition } = req.body;
    if (!targetListId) {
      return res.status(400).json({ success: false, error: 'targetListId is required' });
    }

    const orgId = req.user.organization._id;
    const [card, targetList] = await Promise.all([
      Card.findOne({ _id: req.params.id, organization: orgId }),
      List.findOne({ _id: targetListId, organization: orgId })
    ]);

    if (!card || !targetList) {
      return res.status(404).json({ success: false, error: 'Card or target list not found' });
    }

    const sourceListId = card.list.toString();
    card.list = targetList._id;
    card.board = targetList.board;
    await card.save();

    const destCards = await Card.find({
      list: targetList._id,
      _id: { $ne: card._id }
    }).sort({ position: 1, createdAt: 1 });

    const insertIndex =
      typeof targetPosition === 'number'
        ? Math.max(0, Math.min(targetPosition, destCards.length))
        : destCards.length;

    destCards.splice(insertIndex, 0, card);

    await Promise.all(
      destCards.map((c, idx) => Card.updateOne({ _id: c._id }, { $set: { position: idx } }))
    );

    if (sourceListId !== targetListId) {
      const sourceCards = await Card.find({ list: sourceListId }).sort({ position: 1, createdAt: 1 });
      await Promise.all(
        sourceCards.map((c, idx) => Card.updateOne({ _id: c._id }, { $set: { position: idx } }))
      );
    }

    const updated = await Card.findById(card._id).populate('createdBy', 'name email role');
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Delete card (owner, admin, manager, or creator within same organization)
router.delete('/:id', async (req, res) => {
  try {
    const card = await Card.findOne({
      _id: req.params.id,
      organization: req.user.organization._id
    });
    if (!card) {
      return res.status(404).json({ success: false, error: 'Card not found' });
    }

    const isPrivileged = ['owner', 'admin', 'manager'].includes(req.user.role);
    const isCreator = card.createdBy.toString() === req.user._id.toString();
    if (!isPrivileged && !isCreator) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: only owners, admins, managers, or the card creator can delete this card'
      });
    }

    await card.deleteOne();
    return res.status(200).json({ success: true, message: 'Card deleted' });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid card ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
