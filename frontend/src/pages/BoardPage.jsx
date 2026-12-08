import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Building2,
  Copy,
  Kanban,
  LogOut,
  Pencil,
  Plus,
  Settings,
  UserPlus,
  UserMinus,
  Trash2,
  User as UserIcon,
  X
} from 'lucide-react';
import { apiRequest } from '../api';

const EMPTY_CARD = {
  title: '',
  description: '',
  priority: 'medium',
  assignee: '',
  dueDate: ''
};

export default function BoardPage({ user, onAuth, onLogout }) {
  const [boards, setBoards] = useState([]);
  const [activeBoardId, setActiveBoardId] = useState(null);
  const [lists, setLists] = useState([]);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Drag & drop state
  const [draggedCardId, setDraggedCardId] = useState(null);
  const [dragOverListId, setDragOverListId] = useState(null);

  // Board creation modal
  const [boardModalOpen, setBoardModalOpen] = useState(false);
  const [boardTitle, setBoardTitle] = useState('');
  const [boardDesc, setBoardDesc] = useState('');

  // List creation inline
  const [newListTitle, setNewListTitle] = useState('');

  // Card modal (create or edit)
  const [cardModal, setCardModal] = useState({ open: false, listId: null, card: null });
  const [cardForm, setCardForm] = useState(EMPTY_CARD);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [workspaceUsers, setWorkspaceUsers] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [switchingOrganization, setSwitchingOrganization] = useState(false);
  const [organizationName, setOrganizationName] = useState(user?.organization?.name || '');
  const [newOrganizationName, setNewOrganizationName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteLink, setInviteLink] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [savingOrganization, setSavingOrganization] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [creatingOrganization, setCreatingOrganization] = useState(false);

  const isOwner = user?.role === 'owner';
  const isAdminOrOwner = ['owner', 'admin'].includes(user?.role);
  const isManagerOrAdmin = ['owner', 'admin', 'manager'].includes(user?.role);

  const loadBoards = useCallback(async () => {
    try {
      const res = await apiRequest('/boards');
      setBoards(res.data);
      if (res.data.length > 0 && !activeBoardId) {
        setActiveBoardId(res.data[0]._id);
      } else if (res.data.length === 0) {
        setActiveBoardId(null);
        setLists([]);
        setCards([]);
      }
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeBoardId]);

  useEffect(() => {
    apiRequest('/auth/organizations')
      .then((res) => setOrganizations(res.data))
      .catch((err) => setError(err.message));
  }, []);

  const loadBoardDetails = useCallback(async (boardId) => {
    if (!boardId) return;
    try {
      const res = await apiRequest(`/boards/${boardId}`);
      setLists(res.data.lists);
      setCards(res.data.cards);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  useEffect(() => {
    if (activeBoardId) {
      loadBoardDetails(activeBoardId);
    }
  }, [activeBoardId, loadBoardDetails]);

  const handleCreateBoard = async (e) => {
    e.preventDefault();
    if (!boardTitle.trim()) return;
    try {
      const res = await apiRequest('/boards', {
        method: 'POST',
        body: JSON.stringify({ title: boardTitle.trim(), description: boardDesc.trim() })
      });
      setBoards((prev) => [res.data, ...prev]);
      setActiveBoardId(res.data._id);
      setBoardTitle('');
      setBoardDesc('');
      setBoardModalOpen(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteBoard = async (boardId) => {
    try {
      await apiRequest(`/boards/${boardId}`, { method: 'DELETE' });
      const remaining = boards.filter((b) => b._id !== boardId);
      setBoards(remaining);
      setActiveBoardId(remaining[0]?._id || null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateList = async (e) => {
    e.preventDefault();
    if (!newListTitle.trim() || !activeBoardId) return;
    try {
      const res = await apiRequest('/lists', {
        method: 'POST',
        body: JSON.stringify({ title: newListTitle.trim(), boardId: activeBoardId })
      });
      setLists((prev) => [...prev, res.data]);
      setNewListTitle('');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteList = async (listId) => {
    try {
      await apiRequest(`/lists/${listId}`, { method: 'DELETE' });
      setLists((prev) => prev.filter((l) => l._id !== listId));
      setCards((prev) => prev.filter((c) => c.list !== listId));
    } catch (err) {
      setError(err.message);
    }
  };

  const openCreateCard = (listId) => {
    setCardForm(EMPTY_CARD);
    setCardModal({ open: true, listId, card: null });
  };

  const openEditCard = (card) => {
    setCardForm({
      title: card.title,
      description: card.description || '',
      priority: card.priority || 'medium',
      assignee: card.assignee || '',
      dueDate: card.dueDate ? card.dueDate.slice(0, 10) : ''
    });
    setCardModal({ open: true, listId: card.list, card });
  };

  const handleSaveCard = async (e) => {
    e.preventDefault();
    if (!cardForm.title.trim()) return;
    try {
      const payload = {
        ...cardForm,
        title: cardForm.title.trim(),
        description: cardForm.description.trim(),
        assignee: cardForm.assignee.trim(),
        dueDate: cardForm.dueDate || null
      };

      if (cardModal.card) {
        const res = await apiRequest(`/cards/${cardModal.card._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        setCards((prev) => prev.map((c) => (c._id === res.data._id ? res.data : c)));
      } else {
        const res = await apiRequest('/cards', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            listId: cardModal.listId,
            boardId: activeBoardId
          })
        });
        setCards((prev) => [...prev, res.data]);
      }
      setCardModal({ open: false, listId: null, card: null });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteCard = async (cardId) => {
    try {
      await apiRequest(`/cards/${cardId}`, { method: 'DELETE' });
      setCards((prev) => prev.filter((c) => c._id !== cardId));
    } catch (err) {
      setError(err.message);
    }
  };

  // Drag and Drop Handlers
  const handleDragStart = (e, cardId) => {
    setDraggedCardId(cardId);
    e.dataTransfer.setData('text/plain', cardId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, listId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverListId !== listId) {
      setDragOverListId(listId);
    }
  };

  const handleDropOnList = async (e, targetListId) => {
    e.preventDefault();
    const cardId = e.dataTransfer.getData('text/plain') || draggedCardId;
    setDraggedCardId(null);
    setDragOverListId(null);

    if (!cardId) return;
    const card = cards.find((c) => c._id === cardId);
    if (!card || card.list === targetListId) return;

    const targetListCards = cards.filter((c) => c.list === targetListId);
    const targetPosition = targetListCards.length;

    // Optimistic UI update
    setCards((prev) =>
      prev.map((c) => (c._id === cardId ? { ...c, list: targetListId, position: targetPosition } : c))
    );

    try {
      await apiRequest(`/cards/${cardId}/move`, {
        method: 'PATCH',
        body: JSON.stringify({ targetListId, targetPosition })
      });
    } catch (err) {
      setError(err.message);
      loadBoardDetails(activeBoardId);
    }
  };

  const openSettingsModal = async () => {
    setError('');
    if (isAdminOrOwner) {
      try {
        const res = await apiRequest('/auth/users');
        setWorkspaceUsers(res.data);
      } catch (err) {
        setError(err.message);
        return;
      }
    }
    setSettingsModalOpen(true);
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      const res = await apiRequest(`/auth/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole })
      });
      setWorkspaceUsers((prev) => prev.map((u) => (u._id === userId ? res.data : u)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemoveUser = async (userId) => {
    const target = workspaceUsers.find((member) => member._id === userId);
    if (!target || !window.confirm(`Remove ${target.name} from this organization?`)) return;
    try {
      await apiRequest(`/auth/users/${userId}`, { method: 'DELETE' });
      setWorkspaceUsers((prev) => prev.filter((member) => member._id !== userId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSwitchOrganization = async (e) => {
    const organizationId = e.target.value;
    if (!organizationId || organizationId === user.organization.id) return;
    setSwitchingOrganization(true);
    try {
      const res = await apiRequest(`/auth/organizations/${organizationId}/active`, {
        method: 'PATCH'
      });
      onAuth(res.user, res.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setSwitchingOrganization(false);
    }
  };

  const handleOrganizationRename = async (e) => {
    e.preventDefault();
    if (!organizationName.trim()) return;
    setError('');
    setSavingOrganization(true);
    try {
      const res = await apiRequest('/auth/organization', {
        method: 'PATCH',
        body: JSON.stringify({ name: organizationName.trim() })
      });
      setOrganizationName(res.data.name);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingOrganization(false);
    }
  };

  const handleCreateOrganization = async (e) => {
    e.preventDefault();
    if (!newOrganizationName.trim()) return;
    setError('');
    setCreatingOrganization(true);
    try {
      const res = await apiRequest('/auth/organization', {
        method: 'POST',
        body: JSON.stringify({ organization: newOrganizationName.trim() })
      });
      setSettingsModalOpen(false);
      onAuth(res.user, res.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingOrganization(false);
    }
  };

  const handleCreateInvitation = async (e) => {
    e.preventDefault();
    setError('');
    setCopiedInvite(false);
    setCreatingInvite(true);
    try {
      const res = await apiRequest('/auth/invitations', {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole })
      });
      setInviteLink(`${window.location.origin}/invite/${res.data.token}`);
      setInviteEmail('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedInvite(true);
    } catch (err) {
      setError(`Could not copy invitation link: ${err.message}`);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark">
            <Kanban size={18} />
            <span>Project Board</span>
          </div>
        </div>

        <div className="topbar-right">
          <button type="button" className="btn btn-ghost" onClick={openSettingsModal}>
            <Settings size={15} />
            <span>Settings</span>
          </button>
        </div>
      </header>

      <div className="board-bar">
        <div className="board-tabs">
          {boards.map((board) => (
            <button
              key={board._id}
              type="button"
              className={`board-tab ${activeBoardId === board._id ? 'active' : ''}`}
              onClick={() => setActiveBoardId(board._id)}
            >
              {board.title}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {isManagerOrAdmin && (
            <button type="button" className="btn btn-primary" onClick={() => setBoardModalOpen(true)}>
              <Plus size={15} />
              <span>New Board</span>
            </button>
          )}
          {isAdminOrOwner && activeBoardId && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ color: 'var(--danger)' }}
              onClick={() => handleDeleteBoard(activeBoardId)}
            >
              <Trash2 size={15} />
              <span>Delete Board</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        !settingsModalOpen && <div style={{ padding: '1rem 1.5rem 0' }}>
          <div className="error-banner" style={{ marginBottom: 0 }}>
            {error}
          </div>
        </div>
      )}

      {loading ? (
        <div className="empty-canvas">Loading boards...</div>
      ) : !activeBoardId ? (
        <div className="empty-canvas">
          <div>
            <p style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.4rem' }}>
              No project boards yet
            </p>
            <p style={{ fontSize: '0.9rem' }}>
              {isManagerOrAdmin
                ? 'Click "New Board" above to create your first Kanban board.'
                : 'Ask an Admin or Manager to create a project board.'}
            </p>
          </div>
        </div>
      ) : (
        <main className="canvas">
          {lists.map((list) => {
            const listCards = cards
              .filter((c) => c.list === list._id)
              .sort((a, b) => a.position - b.position);

            return (
              <section
                key={list._id}
                className={`list-col ${dragOverListId === list._id ? 'drag-over' : ''}`}
                onDragOver={(e) => handleDragOver(e, list._id)}
                onDragLeave={() => setDragOverListId(null)}
                onDrop={(e) => handleDropOnList(e, list._id)}
              >
                <div className="list-header">
                  <div className="list-title-wrap">
                    <h2 className="list-title">{list.title}</h2>
                    <span className="list-count">{listCards.length}</span>
                  </div>
                  {isManagerOrAdmin && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      onClick={() => handleDeleteList(list._id)}
                      aria-label="Delete list"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div className="cards-stack">
                  {listCards.map((card) => {
                    const canDelete = isManagerOrAdmin || card.createdBy?._id === user?.id;
                    return (
                      <article
                        key={card._id}
                        className={`card-item ${draggedCardId === card._id ? 'dragging' : ''}`}
                        draggable
                        onDragStart={(e) => handleDragStart(e, card._id)}
                        onDragEnd={() => {
                          setDraggedCardId(null);
                          setDragOverListId(null);
                        }}
                      >
                        <div className="card-top">
                          <div className="card-title">{card.title}</div>
                          <div style={{ display: 'flex', gap: '0.15rem' }}>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: '0.25rem', border: 'none' }}
                              onClick={() => openEditCard(card)}
                              aria-label="Edit card"
                            >
                              <Pencil size={13} />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                className="btn btn-danger-ghost"
                                style={{ padding: '0.25rem' }}
                                onClick={() => handleDeleteCard(card._id)}
                                aria-label="Delete card"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        {card.description && <p className="card-desc">{card.description}</p>}

                        <div className="card-footer">
                          <span className={`badge badge-${card.priority}`}>{card.priority}</span>
                          <div className="card-meta-right">
                            {card.assignee && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <UserIcon size={12} />
                                {card.assignee}
                              </span>
                            )}
                            {card.dueDate && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Calendar size={12} />
                                {new Date(card.dueDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="btn add-card-btn"
                  onClick={() => openCreateCard(list._id)}
                >
                  <Plus size={15} />
                  <span>Add Card</span>
                </button>
              </section>
            );
          })}

          {isManagerOrAdmin && (
            <form className="add-list-col" onSubmit={handleCreateList}>
              <input
                type="text"
                className="input"
                placeholder="New list title..."
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
                style={{ marginBottom: '0.55rem' }}
              />
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                <Plus size={15} />
                <span>Add List</span>
              </button>
            </form>
          )}
        </main>
      )}

      {/* Create Board Modal */}
      {boardModalOpen && (
        <div className="modal-backdrop" onClick={() => setBoardModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">New Project Board</h2>
              <button type="button" className="btn btn-ghost" style={{ padding: '0.35rem' }} onClick={() => setBoardModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateBoard}>
              <div className="field">
                <label htmlFor="board-title">Board Title</label>
                <input
                  id="board-title"
                  type="text"
                  className="input"
                  placeholder="e.g. Q4 Product Launch"
                  value={boardTitle}
                  onChange={(e) => setBoardTitle(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="board-desc">Description</label>
                <textarea
                  id="board-desc"
                  rows={2}
                  className="textarea"
                  placeholder="Optional board summary..."
                  value={boardDesc}
                  onChange={(e) => setBoardDesc(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setBoardModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Board
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Card Modal */}
      {cardModal.open && (
        <div className="modal-backdrop" onClick={() => setCardModal({ open: false, listId: null, card: null })}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">{cardModal.card ? 'Edit Task Card' : 'New Task Card'}</h2>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.35rem' }}
                onClick={() => setCardModal({ open: false, listId: null, card: null })}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveCard}>
              <div className="field">
                <label htmlFor="card-title">Title</label>
                <input
                  id="card-title"
                  type="text"
                  className="input"
                  value={cardForm.title}
                  onChange={(e) => setCardForm({ ...cardForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="card-desc">Description</label>
                <textarea
                  id="card-desc"
                  rows={3}
                  className="textarea"
                  value={cardForm.description}
                  onChange={(e) => setCardForm({ ...cardForm, description: e.target.value })}
                />
              </div>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="card-priority">Priority</label>
                  <select
                    id="card-priority"
                    className="select"
                    value={cardForm.priority}
                    onChange={(e) => setCardForm({ ...cardForm, priority: e.target.value })}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="card-due">Due Date</label>
                  <input
                    id="card-due"
                    type="date"
                    className="input"
                    value={cardForm.dueDate}
                    onChange={(e) => setCardForm({ ...cardForm, dueDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="card-assignee">Assignee</label>
                <input
                  id="card-assignee"
                  type="text"
                  className="input"
                  placeholder="e.g. Ansh"
                  value={cardForm.assignee}
                  onChange={(e) => setCardForm({ ...cardForm, assignee: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setCardModal({ open: false, listId: null, card: null })}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {cardModal.card ? 'Save Changes' : 'Add Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {settingsModalOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsModalOpen(false)}>
          <div className="modal-card organization-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Settings</h2>
              <button type="button" className="btn btn-ghost" style={{ padding: '0.35rem' }} onClick={() => setSettingsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            {error && <div className="error-banner">{error}</div>}
            <section className="settings-section">
              <h3 className="settings-section-title">Account</h3>
              <div className="settings-account">
                <div>
                  <div className="settings-account-name">{user?.name}</div>
                  <div className="settings-account-email">{user?.email}</div>
                </div>
                <span className={`role-badge role-${user?.role}`}>{user?.role}</span>
              </div>
            </section>

            <section className="settings-section">
              <h3 className="settings-section-title">Current organization</h3>
              <div className="settings-organization">
                <div className="settings-organization-name">{organizationName}</div>
                {organizations.length > 1 && (
                  <div className="field">
                    <label htmlFor="active-organization">Switch organization</label>
                    <select
                      id="active-organization"
                      className="select"
                      value={user.organization.id}
                      onChange={handleSwitchOrganization}
                      disabled={switchingOrganization}
                    >
                      {organizations.map((organization) => (
                        <option key={organization.id} value={organization.id}>
                          {organization.name} ({organization.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </section>

            <form onSubmit={handleCreateOrganization} className="organization-create-form">
              <div className="field">
                <label htmlFor="new-organization-name">Create an organization</label>
                <div className="organization-create-row">
                  <input
                    id="new-organization-name"
                    className="input"
                    placeholder="e.g. Acme Studio"
                    value={newOrganizationName}
                    onChange={(e) => setNewOrganizationName(e.target.value)}
                    maxLength={80}
                    required
                  />
                  <button type="submit" className="btn btn-primary" disabled={creatingOrganization}>
                    <Building2 size={15} />
                    <span>{creatingOrganization ? 'Creating...' : 'Create'}</span>
                  </button>
                </div>
              </div>
            </form>

            {isAdminOrOwner && (
              <>
                <form onSubmit={handleOrganizationRename}>
                  <div className="field">
                    <label htmlFor="organization-name">Organization name</label>
                    <div className="organization-create-row">
                      <input
                        id="organization-name"
                        className="input"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        maxLength={80}
                        required
                      />
                      <button type="submit" className="btn btn-ghost" disabled={savingOrganization}>
                        <Pencil size={14} />
                        <span>{savingOrganization ? 'Saving...' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                </form>

                <form onSubmit={handleCreateInvitation} className="organization-invite-form">
              <div className="field">
                <label htmlFor="invite-email">Invite a member</label>
                <input
                  id="invite-email"
                  type="email"
                  className="input"
                  placeholder="teammate@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="invite-role">Role</label>
                <select
                  id="invite-role"
                  className="select"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                >
                  <option value="member">member</option>
                  <option value="manager">manager</option>
                  {isOwner && <option value="admin">admin</option>}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={creatingInvite}>
                <UserPlus size={15} />
                <span>{creatingInvite ? 'Creating link...' : 'Create invitation link'}</span>
              </button>
              {inviteLink && (
                <div style={{ marginTop: '0.75rem' }}>
                  <label htmlFor="invite-link" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Share this link (expires in 7 days)
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input id="invite-link" className="input" value={inviteLink} readOnly />
                    <button type="button" className="btn btn-ghost" onClick={handleCopyInvite}>
                      <Copy size={14} />
                      <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}
                </form>

                <h3 className="settings-section-title settings-members-title">Current members</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '340px', overflowY: 'auto' }}>
              {workspaceUsers.map((u) => (
                <div
                  key={u._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.65rem 0.75rem',
                    border: '1px solid var(--border)',
                    borderRadius: '8px'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{u.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{u.email}</div>
                  </div>
                  {u.role === 'owner' || (!isOwner && u.role === 'admin') ? (
                    <span className={`role-badge role-${u.role}`}>{u.role}</span>
                  ) : (
                    <select
                      className="select"
                      style={{ width: '120px' }}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u._id, e.target.value)}
                      disabled={u._id === user.id}
                    >
                      <option value="member">member</option>
                      <option value="manager">manager</option>
                      {isOwner && <option value="admin">admin</option>}
                    </select>
                  )}
                  {u.role !== 'owner' && (isOwner || u.role !== 'admin') && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      aria-label={`Remove ${u.name} from organization`}
                      title="Remove from organization"
                      onClick={() => handleRemoveUser(u._id)}
                    >
                      <UserMinus size={16} />
                    </button>
                  )}
                </div>
              ))}
                </div>
              </>
            )}
            <div className="settings-signout">
              <button type="button" className="btn btn-ghost" onClick={onLogout}>
                <LogOut size={15} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
