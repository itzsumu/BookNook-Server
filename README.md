# BookNook – Backend API

This is the backend server for **BookNook**, an online library management system. It provides RESTful APIs for user authentication verification, book management, image uploads, and borrowing operations.

## Features

- **Book Management:** Create, read, update, and delete books.
- **Image Upload:** Upload book cover images using ImgBB.
- **Borrow Books:** Manage book borrowing requests.
- **Return Books:** Update borrowing records and restore available book copies.
- **Availability Management:** Track available copies of books.
- **Authentication:** Verify authenticated users using Better Auth JWT tokens.
- **MongoDB Integration:** Store and manage application data using MongoDB.

## Technologies Used

- Node.js
- Express.js
- MongoDB
- MongoDB Node.js Driver
- Better Auth JWT
- ImgBB API
- CORS
- dotenv

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- MongoDB Atlas account
- Git

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/itzsumu/BookNook-Server.git
   ```

2. Navigate to the server directory:

   ```bash
   cd BookNook-Server
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Create a `.env` file in the root directory and configure the environment variables.

### Environment Variables

Add the following variables to `.env`:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
IMGBB_API_KEY=your_imgbb_api_key
```

Replace the placeholder values with your actual credentials. Never commit your `.env` file or expose API keys publicly.

### Run the Development Server

```bash
npm run dev
```

The backend server will run at:

`http://localhost:5000`

## API Overview

The backend provides endpoints for:

- Retrieving all books
- Retrieving individual book details
- Adding new books
- Updating book information
- Deleting books
- Borrowing books
- Returning borrowed books

Protected operations require a valid authentication token.

## Database

BookNook uses MongoDB Atlas to store book information and borrowing records.

## Frontend Repository

The frontend application is maintained separately:

[BookNook Client – GitHub](https://github.com/itzsumu/BookNook-Client)

## Author

**Sumaiya Islam Rouja**

GitHub: [itzsumu](https://github.com/itzsumu)

---

Developed as an academic project for an online library management system.