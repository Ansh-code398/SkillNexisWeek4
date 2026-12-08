import express from 'express';
import Board from '../models/Board.js';
import List from '../models/List.js';
import Card from '../models/Card.js';
import { protect, authorize, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(protect, requireOrganization);

// Create list (owner, admin, or manager)
router.post('/', authorize('owner', 'admin', 'manager'), async (req, res) => {
  try {
    const { title, boardId } = req.body;
    if (!title || !title.trim() || !boardId) {
      return res.status(400).json({ success: false, error: 'List title and boardId are required' });
    }

    const board = await Board.findOne({
      _id: boardId,
      organization: req.user.organization._id
    });
    if (!board) {
      return res.status(404).json({ success: false, error: 'Board not found in your organization' });
    }

    const count = await List.countDocuments({ board: board._id });
    const list = await List.create({
      title: title.trim(),
      board: board._id,
      organization: req.user.organization._id,
      position: count
    });

    return res.status(201).json({ success: true, data: list });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ success: false, error: error.message });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Rename list (owner, admin, or manager)
router.put('/:id', authorize('owner', 'admin', 'manager'), async (req, res) => {
  try {
    const list = await List.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization._id },
      { $set: { title: req.body.title } },
      { new: true, runValidators: true }
    );
    if (!list) {
      return res.status(404).json({ success: false, error: 'List not found' });
    }
    return res.status(200).json({ success: true, data: list });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid list ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Delete list and its cards (owner, admin, or manager)
router.delete('/:id', authorize('owner', 'admin', 'manager'), async (req, res) => {
  try {
    const list = await List.findOne({
      _id: req.params.id,
      organization: req.user.organization._id
    });
    if (!list) {
      return res.status(404).json({ success: false, error: 'List not found' });
    }

    await Promise.all([Card.deleteMany({ list: list._id }), list.deleteOne()]);
    return res.status(200).json({ success: true, message: 'List deleted' });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid list ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
