import express from 'express';
import Board from '../models/Board.js';
import List from '../models/List.js';
import Card from '../models/Card.js';
import { protect, authorize, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(protect, requireOrganization);

// Get all boards in current user's organization
router.get('/', async (req, res) => {
  try {
    const boards = await Board.find({ organization: req.user.organization._id })
      .populate('owner', 'name email role')
      .sort({ createdAt: -1 });
    return res.status(200).json({ success: true, count: boards.length, data: boards });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Get single board in current user's organization with ordered lists and cards
router.get('/:id', async (req, res) => {
  try {
    const board = await Board.findOne({
      _id: req.params.id,
      organization: req.user.organization._id
    }).populate('owner', 'name email role');

    if (!board) {
      return res.status(404).json({ success: false, error: 'Board not found' });
    }

    const [lists, cards] = await Promise.all([
      List.find({ board: board._id, organization: req.user.organization._id }).sort({
        position: 1,
        createdAt: 1
      }),
      Card.find({ board: board._id, organization: req.user.organization._id })
        .populate('createdBy', 'name email role')
        .sort({ position: 1, createdAt: 1 })
    ]);

    return res.status(200).json({
      success: true,
      data: { board, lists, cards }
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid board ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Create board (owner, admin, or manager) + default lists
router.post('/', authorize('owner', 'admin', 'manager'), async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, error: 'Board title is required' });
    }

    const orgId = req.user.organization._id;
    const board = await Board.create({
      title: title.trim(),
      description: description ? description.trim() : '',
      organization: orgId,
      owner: req.user._id
    });

    await List.insertMany([
      { title: 'To Do', board: board._id, organization: orgId, position: 0 },
      { title: 'In Progress', board: board._id, organization: orgId, position: 1 },
      { title: 'Done', board: board._id, organization: orgId, position: 2 }
    ]);

    const populated = await board.populate('owner', 'name email role');
    return res.status(201).json({ success: true, data: populated });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, error: error.message });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Update board (owner, admin, or manager)
router.put('/:id', authorize('owner', 'admin', 'manager'), async (req, res) => {
  try {
    const board = await Board.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization._id },
      { $set: { title: req.body.title, description: req.body.description } },
      { new: true, runValidators: true }
    );
    if (!board) {
      return res.status(404).json({ success: false, error: 'Board not found' });
    }
    return res.status(200).json({ success: true, data: board });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid board ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Delete board (owner or admin)
router.delete('/:id', authorize('owner', 'admin'), async (req, res) => {
  try {
    const board = await Board.findOne({
      _id: req.params.id,
      organization: req.user.organization._id
    });
    if (!board) {
      return res.status(404).json({ success: false, error: 'Board not found' });
    }

    await Promise.all([
      Card.deleteMany({ board: board._id }),
      List.deleteMany({ board: board._id }),
      board.deleteOne()
    ]);

    return res.status(200).json({ success: true, message: 'Board deleted' });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, error: 'Invalid board ID' });
    }
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
