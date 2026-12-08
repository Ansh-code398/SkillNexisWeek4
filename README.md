# Week 4: Project Management Dashboard (Major Project)

Full-stack organization-scoped Kanban Project Management Dashboard built with Bun, ES6 modules, React (Vite), Express, and local MongoDB (`mongodb://127.0.0.1:27017/week4_pm_db`).

## Features
- **Organization Isolation**: Boards, lists, cards, and user lists are strictly scoped to each user's organization.
- **Organization Membership**: Users may create multiple organizations and switch between them. Joining an existing organization requires a seven-day, email-bound invitation link created by an owner or admin; owners and admins can also rename their organization.
- **Role Hierarchy**:
  - The creator of an organization is assigned `owner`.
  - Only owners can invite users as `admin`; owners and admins can invite `manager` and `member` roles.
  - `owner`: Full control — can promote/demote `member`, `manager`, and `admin`, plus delete boards.
  - `admin`: Can promote/demote and remove `member` and `manager` users (cannot create, modify, or remove `admin`s), manage boards/lists/cards, and delete boards.
  - Only owners can remove admins; organization owners cannot be removed.
  - `manager`: Create/edit boards, add/delete lists, manage cards.
  - `member`: Create/edit/drag-and-drop cards and delete own cards.
- **Drag-and-Drop**: Drag task cards across lists with optimistic UI updates and persistent position reordering in MongoDB.

## Running the Project

```bash
# Install backend & frontend dependencies
cd backend && bun install
cd ../frontend && bun install

# Start both frontend (5177) and backend (5007) concurrently
cd frontend && bun run dev:all
```
