# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

NUS students who want to find and participate in discussions with other NUS students. The user confirmed that the current NUS student forum scope should remain.

## Product Purpose

NUS Forum is a university discussion website created for the CVWO Winter Assignment 2025. It lets students organize conversations into topics, publish posts, reply with comments, and react to contributions.

Successful core use means a student can find a relevant discussion, contribute to it, and return to content they liked. No quantitative success targets have been established.

## Operating Context

- Visitors enter through the welcome page and register or log in with a username and password.
- Forum pages require sign-in in the current implementation.
- The main discussion hierarchy is topic → post → comment.
- Students browse topics, open a topic's posts, and open a post's comments.
- The Likes page provides separate views for liked posts and liked comments.
- A user's profile shows posts authored by that user.
- Local development uses the React frontend in `frontend/` and the Go API in `backend/`, with PostgreSQL and environment configuration described in `README.md`.

## Capabilities and Constraints

### Existing capabilities

- Register, log in, and log out.
- Create topics, posts, and comments; the interface exposes editing and deletion for the author's own contributions where supported by the current view.
- Sort topics by post count or title; sort posts and comments by votes or creation time.
- Search posts within a topic and comments within a post. The current topic list has sorting but no search control.
- Like or dislike posts and comments, change or remove a vote, and view vote totals.
- Revisit liked posts and comments and view other users' posts through their profiles.

### Confirmed constraints

- Preserve the existing stack: React and TypeScript with MUI, React Router, Axios, and TanStack Query; a Go API using chi; PostgreSQL; and the existing Docker setup.
- Keep the NUS student forum audience and current product scope.
- The user specified no additional product constraints.

### Open decisions

- No product-specific accessibility standard or additional user access needs have been specified.
- No distinct market-positioning claim or quantitative success criteria have been confirmed.

## Brand Commitments

The existing product name is NUS Forum. The user has not requested a name change or supplied additional voice or identity requirements.

## Evidence on Hand

- `README.md` records the assignment origin, feature overview, stack, API endpoints, development instructions, and deployment addresses. Those addresses are documented references; availability was not checked during initialization.
- `frontend/src/routes/AppRoutes.tsx`, `frontend/src/pages/`, and `frontend/src/components/` provide the existing workflows, interface copy, and implementation.
- `backend/internal/` and `backend/migrations/` provide API behavior and database definitions.
- `frontend/public/images/logo.jpg` is an existing image asset referenced by the page shell.
- No verified testimonials, usage statistics, or institutional endorsement were supplied during initialization. Future work must source such claims before publishing them.

## Product Principles

1. Keep decisions grounded in NUS students' discussion needs.
2. Preserve the topic, post, and comment hierarchy and the ability to find, read, and contribute to conversations.
3. Preserve voting, liked-content retrieval, and author context when improving discussion workflows.
4. Work within the existing stack and confirmed scope unless the user requests a change.
