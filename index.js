
const express = require("express");
const cors = require("cors");
const {
    MongoClient,
    ServerApiVersion,
    ObjectId,
} = require("mongodb");


require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

// ======================================
// MIDDLEWARE
// ======================================

const allowedOrigins = [
    "http://localhost:3000",
    process.env.CLIENT_URL,
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
}));

app.use(express.json({ limit: "15mb" }));

// ======================================
// MONGODB CONNECTION
// ======================================

const client = new MongoClient(process.env.MONGODB_URI, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    },
});

let booksCollection;
let borrowsCollection;
let dbPromise = null;

async function connectDB() {
    if (!dbPromise) {
        dbPromise = (async () => {
            await client.connect();

            const db = client.db("BookNook");

            booksCollection = db.collection("books");
            borrowsCollection = db.collection("borrows");

            await borrowsCollection.createIndex(
                {
                    bookId: 1,
                    userEmail: 1,
                },
                {
                    unique: true,
                    partialFilterExpression: {
                        status: "Borrowed",
                    },
                }
            );

            await client.db("admin").command({ ping: 1 });

            console.log("MongoDB Connected Successfully!");

        })().catch((error) => {
            dbPromise = null;
            throw error;
        });
    }

    return dbPromise;
}

// Connect to MongoDB before handling API requests
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error("MongoDB Connection Error:", error);

        res.status(500).send({
            message: "Database connection failed.",
        });
    }
});
// ======================================
// JWT VERIFICATION
// ======================================

const AUTH_BASE_URL =
  process.env.BETTER_AUTH_URL || "http://localhost:3000";

let JWKS;

async function verifyToken(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).send({
                message: "Unauthorized access. Please log in.",
            });
        }

        const token = authHeader.split(" ")[1];
        
        const { createRemoteJWKSet, jwtVerify } = await import("jose");

if (!JWKS) {
  JWKS = createRemoteJWKSet(
    new URL("/api/auth/jwks", AUTH_BASE_URL)
  );
}
        const { payload } = await jwtVerify(token, JWKS);

        if (!payload.sub) {
            return res.status(401).send({
                message: "Invalid authentication token.",
            });
        }

        req.user = {
            id: payload.sub,
            email: payload.email,
            name: payload.name,
        };

        next();
    } catch (error) {
        console.error("JWT Verification Error:", error.message);

        return res.status(401).send({
            message: "Invalid or expired authentication token.",
        });
    }
}

// ======================================
// HOME ROUTE
// ======================================

app.get("/", (req, res) => {
    res.send("BookNook Server is Running!");
});

// ======================================
// IMAGE UPLOAD - IMGBB
// ======================================

app.post("/upload-image", verifyToken, async (req, res) => {
    try {
        const { image } = req.body;

        if (!image) {
            return res.status(400).send({
                message: "Image is required.",
            });
        }

        if (!process.env.IMGBB_API_KEY) {
            return res.status(500).send({
                message: "ImgBB API key is missing.",
            });
        }

        const formData = new URLSearchParams();
        formData.append("image", image);

        const response = await fetch(
            `https://api.imgbb.com/1/upload?key=${process.env.IMGBB_API_KEY}`,
            {
                method: "POST",
                body: formData,
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            return res.status(400).send({
                message: "Image upload failed.",
            });
        }

        res.send({
            message: "Image uploaded successfully!",
            imageUrl: data.data.url,
        });
    } catch (error) {
        console.error("Image Upload Error:", error);

        res.status(500).send({
            message: "Failed to upload image.",
        });
    }
});

// ======================================
// GET ALL BOOKS
// ======================================

app.get("/books", async (req, res) => {
    try {
        const { search, category } = req.query;

        const query = {};

        if (category && category !== "All") {
            query.category = category;
        }

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: "i" } },
                { author: { $regex: search, $options: "i" } },
            ];
        }

        const books = await booksCollection
            .find(query)
            .sort({ addedAt: -1 })
            .toArray();

        res.send(books);
    } catch (error) {
        console.error("Get Books Error:", error);

        res.status(500).send({
            message: "Failed to fetch books.",
        });
    }
});

// ======================================
// GET SINGLE BOOK
// ======================================

app.get("/books/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).send({
                message: "Invalid book ID.",
            });
        }

        const book = await booksCollection.findOne({
            _id: new ObjectId(id),
        });

        if (!book) {
            return res.status(404).send({
                message: "Book not found.",
            });
        }

        res.send(book);
    } catch (error) {
        console.error("Get Single Book Error:", error);

        res.status(500).send({
            message: "Failed to fetch book.",
        });
    }
});

// ======================================
// ADD NEW BOOK
// ======================================

app.post("/books", verifyToken, async (req, res) => {
    try {
        const {
            title,
            author,
            category,
            description,
            imageUrl,
            totalCopies,
        } = req.body;

        if (
            !title ||
            !author ||
            !category ||
            !description ||
            !imageUrl
        ) {
            return res.status(400).send({
                message: "Please provide all required book information.",
            });
        }

        const copies = Number(totalCopies);

        if (!Number.isInteger(copies) || copies < 1) {
            return res.status(400).send({
                message: "Total copies must be at least 1.",
            });
        }

        if (!req.user.email) {
            return res.status(401).send({
                message: "User email not found in authentication token.",
            });
        }

        const newBook = {
            title: title.trim(),
            author: author.trim(),
            category,
            description: description.trim(),
            imageUrl,
            totalCopies: copies,
            availableCopies: copies,
            userName: req.user.name || "",
            userEmail: req.user.email.toLowerCase(),
            addedAt: new Date(),
        };

        const result = await booksCollection.insertOne(newBook);

        res.status(201).send({
            message: "Book added successfully!",
            insertedId: result.insertedId,
        });
    } catch (error) {
        console.error("Add Book Error:", error);

        res.status(500).send({
            message: "Failed to add book.",
        });
    }
});

// ======================================
// UPDATE BOOK
// ======================================

app.patch("/books/:id", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).send({
                message: "Invalid book ID.",
            });
        }

        if (!req.user.email) {
            return res.status(401).send({
                message: "User email not found in authentication token.",
            });
        }

        const existingBook = await booksCollection.findOne({
            _id: new ObjectId(id),
            userEmail: req.user.email.toLowerCase(),
        });

        if (!existingBook) {
            return res.status(404).send({
                message: "Book not found or you do not own this book.",
            });
        }

        const {
            title,
            author,
            category,
            description,
            imageUrl,
            totalCopies,
        } = req.body;

        const updateFields = {};

        if (title !== undefined) {
            updateFields.title = title.trim();
        }

        if (author !== undefined) {
            updateFields.author = author.trim();
        }

        if (category !== undefined) {
            updateFields.category = category;
        }

        if (description !== undefined) {
            updateFields.description = description.trim();
        }

        if (imageUrl !== undefined) {
            updateFields.imageUrl = imageUrl;
        }

        if (totalCopies !== undefined) {
            const newTotal = Number(totalCopies);

            if (!Number.isInteger(newTotal) || newTotal < 1) {
                return res.status(400).send({
                    message: "Total copies must be at least 1.",
                });
            }

            const borrowedCopies =
                existingBook.totalCopies -
                existingBook.availableCopies;

            if (newTotal < borrowedCopies) {
                return res.status(400).send({
                    message:
                        "Total copies cannot be less than currently borrowed copies.",
                });
            }

            updateFields.totalCopies = newTotal;
            updateFields.availableCopies = newTotal - borrowedCopies;
        }

        if (Object.keys(updateFields).length === 0) {
            return res.status(400).send({
                message: "No update information provided.",
            });
        }

        updateFields.updatedAt = new Date();

        await booksCollection.updateOne(
            {
                _id: new ObjectId(id),
                userEmail: req.user.email.toLowerCase(),
            },
            {
                $set: updateFields,
            }
        );

        res.send({
            message: "Book updated successfully!",
        });
    } catch (error) {
        console.error("Update Book Error:", error);

        res.status(500).send({
            message: "Failed to update book.",
        });
    }
});

// ======================================
// DELETE BOOK
// ======================================

app.delete("/books/:id", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).send({
                message: "Invalid book ID.",
            });
        }

        const existingBook = await booksCollection.findOne({
            _id: new ObjectId(id),
            userEmail: req.user.email?.toLowerCase(),
        });

        if (!existingBook) {
            return res.status(404).send({
                message: "Book not found or you do not own this book.",
            });
        }

        const activeBorrow = await borrowsCollection.findOne({
            bookId: id,
            status: "Borrowed",
        });

        if (activeBorrow) {
            return res.status(400).send({
                message:
                    "This book cannot be deleted because it has active borrows.",
            });
        }

        await booksCollection.deleteOne({
            _id: new ObjectId(id),
            userEmail: req.user.email.toLowerCase(),
        });

        res.send({
            message: "Book deleted successfully!",
        });
    } catch (error) {
        console.error("Delete Book Error:", error);

        res.status(500).send({
            message: "Failed to delete book.",
        });
    }
});

// ======================================
// GET MY BORROWS
// ======================================

app.get("/borrows", verifyToken, async (req, res) => {
    try {
        const userEmail = req.user.email;

        if (!userEmail) {
            return res.status(401).send({
                message: "User email not found in authentication token.",
            });
        }

        const borrows = await borrowsCollection
            .find({
                userEmail: userEmail.toLowerCase(),
            })
            .sort({ borrowedAt: -1 })
            .toArray();

        res.send(borrows);
    } catch (error) {
        console.error("Get Borrows Error:", error);

        res.status(500).send({
            message: "Failed to fetch borrow records.",
        });
    }
});

// ======================================
// BORROW BOOK
// ======================================

app.post("/borrows", verifyToken, async (req, res) => {
    let borrowId;

    try {
        const { bookId } = req.body;

        if (!bookId || !ObjectId.isValid(bookId)) {
            return res.status(400).send({
                message: "Valid book ID is required.",
            });
        }

        if (!req.user.email) {
            return res.status(401).send({
                message: "User email not found in authentication token.",
            });
        }

        const normalizedEmail = req.user.email.toLowerCase();

        const book = await booksCollection.findOne({
            _id: new ObjectId(bookId),
        });

        if (!book) {
            return res.status(404).send({
                message: "Book not found.",
            });
        }

        const newBorrow = {
            bookId: bookId,
            bookTitle: book.title,
            bookAuthor: book.author,
            bookImage: book.imageUrl || "",
            userName: req.user.name || "",
            userEmail: normalizedEmail,
            borrowedAt: new Date(),
            status: "Borrowed",
        };

        const borrowResult = await borrowsCollection.insertOne(newBorrow);
        borrowId = borrowResult.insertedId;

        const updateResult = await booksCollection.updateOne(
            {
                _id: new ObjectId(bookId),
                availableCopies: { $gt: 0 },
            },
            {
                $inc: { availableCopies: -1 },
            }
        );

        if (updateResult.modifiedCount === 0) {
            await borrowsCollection.deleteOne({
                _id: borrowId,
            });

            return res.status(400).send({
                message: "Sorry, this book is out of stock.",
            });
        }

        res.status(201).send({
            message: "Book borrowed successfully!",
            borrowId: borrowId,
        });
    } catch (error) {
        if (borrowId) {
            await borrowsCollection.deleteOne({
                _id: borrowId,
            }).catch(console.error);
        }

        if (error.code === 11000) {
            return res.status(409).send({
                message:
                    "You have already borrowed this book. Return it before borrowing again.",
            });
        }

        console.error("Borrow Book Error:", error);

        res.status(500).send({
            message: "Failed to borrow book.",
        });
    }
});

// ======================================
// RETURN BOOK
// ======================================

app.delete("/borrows/:id", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const userEmail = req.user.email;

        if (!ObjectId.isValid(id)) {
            return res.status(400).send({
                message: "Valid borrow ID is required.",
            });
        }

        if (!userEmail) {
            return res.status(401).send({
                message: "User email not found in authentication token.",
            });
        }

        const borrow = await borrowsCollection.findOneAndUpdate(
            {
                _id: new ObjectId(id),
                userEmail: userEmail.toLowerCase(),
                status: "Borrowed",
            },
            {
                $set: {
                    status: "Returned",
                    returnedAt: new Date(),
                },
            },
            {
                returnDocument: "before",
            }
        );

        if (!borrow) {
            return res.status(404).send({
                message:
                    "Active borrow record not found. It may already be returned.",
            });
        }

        await booksCollection.updateOne(
            {
                _id: new ObjectId(borrow.bookId),
            },
            {
                $inc: { availableCopies: 1 },
            }
        );

        res.send({
            message: "Book returned successfully!",
        });
    } catch (error) {
        console.error("Return Book Error:", error);

        res.status(500).send({
            message: "Failed to return book.",
        });
    }
});

// ======================================
// CONNECT DATABASE AND START SERVER
// ======================================

if (require.main === module) {
    connectDB()
        .then(() => {
            app.listen(PORT, () => {
                console.log(
                    `BookNook server running on port ${PORT}`
                );
            });
        })
        .catch((error) => {
            console.error("MongoDB Connection Error:", error);
        });
}

module.exports = app;