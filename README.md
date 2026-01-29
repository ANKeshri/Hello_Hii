# Hello-Hii Chat Application

A real-time chat application built with Node.js backend and React frontend.

## Architecture

![Architecture Diagram](./assets/image.png)

## Tech Stack

### Backend (localhost:3000)
- Node.js
- Express.js
- Serves API endpoints

### Frontend (localhost:5173)
- React
- Vite
- Serves static assets

## Getting Started

### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## API Endpoints

- `/api/auth/signup` - User registration
- `/api/auth/login` - User login
- `/api/auth/logout` - User logout

## License

MIT


<!-- Logout is generally preferred as a POST method for several security reasons:

State-changing operation: Logout modifies server state (invalidates sessions/tokens), so it should use POST (which is meant for state-changing actions) rather than GET (which should be idempotent and safe).

CSRF protection: POST requests require CSRF tokens in request bodies, which are harder to forge. GET requests can be triggered from external sites via links or images, making them vulnerable to CSRF attacks where attackers could trick users into logging out.

URL exposure: With GET, the logout endpoint appears in browser history, logs, and HTTP referer headers. This exposes sensitive information about your authentication flow and endpoints.

No accidental triggering: GET requests can be triggered accidentally through:

Prefetching links
Crawlers/bots following links
External site referrers
POST requires intentional form submission or explicit API calls.

HTTP semantics: RFC 7231 specifies GET should not have side effects. Using POST correctly signals that this is a state-changing operation. -->