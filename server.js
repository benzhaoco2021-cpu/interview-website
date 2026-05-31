const express = require('express');
const anthropic = require('@anthropic-ai/sdk');
const cors = require('cors');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

const ai = new anthropic.Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY
});

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Track daily interview counts per IP
const dailyInterviews = {};
const DAILY_LIMIT = 3;

function getToday() {
    return new Date().toISOString().split('T')[0];
}

function getUserKey(ip) {
    return `${ip}_${getToday()}`;
}

function getRemainingInterviews(ip) {
    const key = getUserKey(ip);
    const used = dailyInterviews[key] || 0;
    return Math.max(0, DAILY_LIMIT - used);
}

function incrementInterviewCount(ip) {
    const key = getUserKey(ip);
    dailyInterviews[key] = (dailyInterviews[key] || 0) + 1;
}

// Check remaining interviews
app.get('/api/remaining', (req, res) => {
    const ip = req.ip;
    const remaining = getRemainingInterviews(ip);
    res.json({ remaining, limit: DAILY_LIMIT });
});

app.post('/api/start', async (req, res) => {
    const ip = req.ip;
    const remaining = getRemainingInterviews(ip);

    if (remaining <= 0) {
        return res.status(429).json({
            error: 'daily_limit_reached',
            message: 'You have reached your daily limit of 3 interviews!'
        });
    }

    const { type, detail1, detail2, detail3 } = req.body;

    let context = '';
    if (type === 'tech') {
        context = `Role: ${detail1} at ${detail2}, Experience: ${detail3}`;
    } else if (type === 'college') {
        context = `College: ${detail1}, Major: ${detail2}, Strength: ${detail3}`;
    } else {
        context = `Position: ${detail1} at ${detail2}, Experience: ${detail3}`;
    }

    const message = await ai.messages.create({
        model: 'claude-sonnet-4-5',
        max_tokens: 1000,
        system: 'You are an expert interviewer. Ask ONE specific realistic interview question based on the context. Just the question, nothing else.',
        messages: [{ role: 'user', content: `Context: ${context}\nAsk question number 1.` }]
    });

    // Increment count when interview starts
    incrementInterviewCount(ip);
    const newRemaining = getRemainingInterviews(ip);

    res.json({
        question: message.content[0].text,
        context: context,
        remaining: newRemaining
    });
});

app.post('/api/answer', async (req, res) => {
    const { question, answer, context, questionNumber } = req.body;

    const feedback = await ai.messages.create({
        model: 'claude-sonnet-4-5',
        max_tokens: 1000,
        system: 'You are an expert interviewer giving feedback. Be encouraging but honest. Keep feedback under 150 words. Format: ✅ Strengths, 💡 Areas to improve, ⭐ Score out of 10.',
        messages: [{ role: 'user', content: `Context: ${context}\nQuestion: ${question}\nAnswer: ${answer}\nGive feedback.` }]
    });

    let nextQuestion = null;
    if (questionNumber < 5) {
        const next = await ai.messages.create({
            model: 'claude-sonnet-4-5',
            max_tokens: 1000,
            system: 'You are an expert interviewer. Ask ONE specific realistic interview question. Just the question, nothing else.',
            messages: [{ role: 'user', content: `Context: ${context}\nPrevious question: ${question}\nAsk question number ${questionNumber + 1}. Don't repeat topics.` }]
        });
        nextQuestion = next.content[0].text;
    }

    res.json({
        feedback: feedback.content[0].text,
        nextQuestion: nextQuestion
    });
});

app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});