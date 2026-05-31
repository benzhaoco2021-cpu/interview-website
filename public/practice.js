const sb = window.supabase.createClient(
    'https://fnkbzqdajolhhjbebdcr.supabase.co',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZua2J6cWRham9saGhqYmViZGNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAxODU0MTYsImV4cCI6MjA5NTc2MTQxNn0.W_Mf6P3IGpgRy_0fKIGmvX6Px3RfBBxeak72XDyVt9A'
);

let interviewType = '';
let context = '';
let currentQuestion = '';
let questionNumber = 0;
let currentSession = null;

function loadHistory() {
    try {
        return JSON.parse(localStorage.getItem('interviewHistory') || '[]');
    } catch {
        return [];
    }
}

function saveHistory(history) {
    localStorage.setItem('interviewHistory', JSON.stringify(history));
}

// Holds whatever history is currently displayed in the sidebar
let sidebarHistory = [];

async function renderSidebar() {
    const list = document.getElementById('sidebar-list');

    // Decide source: database if logged in, localStorage if not
    const { data: { session } } = await sb.auth.getSession();

    if (session) {
        // Logged in → load from database
        try {
            const { data, error } = await sb
                .from('interviews')
                .select('*')
                .eq('user_id', session.user.id)
                .order('created_at', { ascending: true });

            if (error) throw error;

            // Map database rows into the same shape the sidebar expects
            sidebarHistory = (data || []).map(row => ({
                type: row.type,
                title: row.title,
                date: row.created_at,
                context: row.context,
                history: row.history,
                scores: row.scores,
                avgScore: row.avg_score
            }));
        } catch (err) {
            console.error('Could not load history from database:', err);
            sidebarHistory = [];
        }
    } else {
        // Logged out → use localStorage
        sidebarHistory = loadHistory();
    }

    if (sidebarHistory.length === 0) {
        list.innerHTML = '<div class="sidebar-empty">No interviews yet.<br>Start one to see history!</div>';
        return;
    }

    list.innerHTML = sidebarHistory.map((item, index) => {
        const icons = { tech: '💻', college: '🎓', job: '💼' };
        const icon = icons[item.type] || '🎯';
        const date = new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const score = item.avgScore ? `${item.avgScore.toFixed(1)}/10` : 'In progress';

        return `
            <button class="sidebar-item" onclick="reviewInterview(${index})">
                <div class="sidebar-item-title">${icon} ${item.title}</div>
                <div class="sidebar-item-meta">
                    <span>${date}</span>
                    <span class="sidebar-item-score">⭐ ${score}</span>
                </div>
            </button>
        `;
    }).reverse().join('');
}

function reviewInterview(index) {
    const reversed = [...sidebarHistory].reverse();
    const item = reversed[index];

    hideAll();
    document.getElementById('review').classList.remove('hidden');
    document.getElementById('review-title').textContent = item.title;
    document.getElementById('review-meta').textContent = `${new Date(item.date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · Average score: ${item.avgScore ? item.avgScore.toFixed(1) + '/10' : 'N/A'}`;

    const container = document.getElementById('review-container');
    container.innerHTML = '';

    item.history.forEach((h, i) => {
        addBubbleToContainer(container, `Question ${i + 1} of 5:\n\n${h.question}`, 'bot');
        if (h.answer) addBubbleToContainer(container, h.answer, 'user');
        if (h.feedback) addBubbleToContainer(container, h.feedback, 'feedback');
    });

    document.querySelectorAll('.sidebar-item').forEach((el, i) => {
        el.classList.toggle('active', i === index);
    });
}

function addBubbleToContainer(container, text, type) {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${type}`;
    bubble.textContent = text;
    container.appendChild(bubble);
}

function hideAll() {
    ['survey', 'loading', 'interview', 'review', 'complete', 'paywall'].forEach(id => {
        document.getElementById(id).classList.add('hidden');
    });
}

function startNewInterview() {
    interviewType = '';
    context = '';
    currentQuestion = '';
    questionNumber = 0;
    currentSession = null;

    document.getElementById('chat-container').innerHTML = '';
    document.getElementById('answer-input').value = '';
    document.getElementById('answer-box').classList.remove('hidden');
    document.getElementById('submit-btn').disabled = false;
    document.getElementById('submit-btn').textContent = 'Submit Answer →';

    document.querySelectorAll('.step-section').forEach(s => s.classList.add('hidden'));
    document.getElementById('step1').classList.remove('hidden');

    updateSurveyProgress(1);

    document.querySelectorAll('.sidebar-item').forEach(el => el.classList.remove('active'));

    hideAll();
    document.getElementById('survey').classList.remove('hidden');
}

function updateSurveyProgress(step) {
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById(`prog-${i}`);
        if (i < step) {
            el.classList.add('done');
            el.classList.remove('active');
            el.textContent = '✓';
        } else if (i === step) {
            el.classList.add('active');
            el.classList.remove('done');
            el.textContent = i;
        } else {
            el.classList.remove('active', 'done');
            el.textContent = i;
        }
    }
    for (let i = 1; i <= 3; i++) {
        const line = document.getElementById(`line-${i}`);
        if (i < step) {
            line.classList.add('done');
        } else {
            line.classList.remove('done');
        }
    }
}

function selectType(type) {
    interviewType = type;

    setTimeout(() => {
        document.getElementById('step1').classList.add('hidden');
        document.getElementById('step2').classList.remove('hidden');
        updateSurveyProgress(2);

        if (type === 'tech') {
            document.getElementById('step2-question').textContent = 'What role are you interviewing for?';
            document.getElementById('step2-subtitle').textContent = 'Be specific — e.g. Software Engineer, Frontend Developer, Data Scientist';
            document.getElementById('detail1').placeholder = 'e.g. Software Engineer';
        } else if (type === 'college') {
            document.getElementById('step2-question').textContent = 'Which college are you applying to?';
            document.getElementById('step2-subtitle').textContent = 'Enter the school name — e.g. Harvard, MIT, UCLA';
            document.getElementById('detail1').placeholder = 'e.g. Harvard University';
        } else {
            document.getElementById('step2-question').textContent = 'What position are you interviewing for?';
            document.getElementById('step2-subtitle').textContent = 'Be specific — e.g. Marketing Manager, Financial Analyst';
            document.getElementById('detail1').placeholder = 'e.g. Marketing Manager';
        }

        document.getElementById('detail1').focus();
    }, 200);
}

function goToStep3() {
    const detail1 = document.getElementById('detail1').value.trim();
    if (!detail1) {
        shake('detail1');
        return;
    }

    document.getElementById('step2').classList.add('hidden');
    document.getElementById('step3').classList.remove('hidden');
    updateSurveyProgress(3);

    if (interviewType === 'tech') {
        document.getElementById('step3-question').textContent = 'What company are you interviewing at?';
        document.getElementById('step3-subtitle').textContent = 'e.g. Google, Meta, Amazon, a startup';
        document.getElementById('detail2').placeholder = 'e.g. Google';
    } else if (interviewType === 'college') {
        document.getElementById('step3-question').textContent = 'What major are you applying for?';
        document.getElementById('step3-subtitle').textContent = 'e.g. Computer Science, Business, Pre-Med';
        document.getElementById('detail2').placeholder = 'e.g. Computer Science';
    } else {
        document.getElementById('step3-question').textContent = 'What company or industry?';
        document.getElementById('step3-subtitle').textContent = 'e.g. Google, Finance industry, Healthcare';
        document.getElementById('detail2').placeholder = 'e.g. Google';
    }

    document.getElementById('detail2').focus();
}

function goToStep4() {
    const detail2 = document.getElementById('detail2').value.trim();
    if (!detail2) {
        shake('detail2');
        return;
    }

    document.getElementById('step3').classList.add('hidden');
    document.getElementById('step4').classList.remove('hidden');
    updateSurveyProgress(4);

    if (interviewType === 'college') {
        document.getElementById('step4-question').textContent = 'What is your biggest strength?';
        document.getElementById('step4-subtitle').textContent = 'This helps us tailor the questions to highlight your best qualities';
        document.getElementById('step4-options').innerHTML = `
            <button class="option-btn" onclick="startInterview('Leadership')">👑 Leadership</button>
            <button class="option-btn" onclick="startInterview('Research experience')">🔬 Research experience</button>
            <button class="option-btn" onclick="startInterview('Community service')">🤝 Community service</button>
            <button class="option-btn" onclick="startInterview('Entrepreneurship')">🚀 Entrepreneurship</button>
        `;
    } else {
        document.getElementById('step4-question').textContent = 'What is your experience level?';
        document.getElementById('step4-subtitle').textContent = 'This helps us calibrate the difficulty of your questions';
        document.getElementById('step4-options').innerHTML = `
            <button class="option-btn" onclick="startInterview('Entry level 0-2 years')">🌱 Entry level (0-2 years)</button>
            <button class="option-btn" onclick="startInterview('Mid level 2-5 years')">⭐ Mid level (2-5 years)</button>
            <button class="option-btn" onclick="startInterview('Senior level 5+ years')">🏆 Senior level (5+ years)</button>
        `;
    }
}

function shake(id) {
    const el = document.getElementById(id);
    el.style.borderColor = '#ff3b30';
    el.style.animation = 'shake 0.3s ease';
    setTimeout(() => {
        el.style.borderColor = '';
        el.style.animation = '';
    }, 500);
}

function goBack(step) {
    document.querySelectorAll('.step-section').forEach(s => s.classList.add('hidden'));
    document.getElementById(`step${step}`).classList.remove('hidden');
    updateSurveyProgress(step);
}

async function startInterview(detail3) {
    const detail1 = document.getElementById('detail1').value.trim();
    const detail2 = document.getElementById('detail2').value.trim();

    hideAll();
    document.getElementById('loading').classList.remove('hidden');

    // Check per-account daily limit if logged in (Pro users skip the limit)
    const { data: { session: authSession } } = await sb.auth.getSession();
    if (authSession) {
        // Check if user is Pro
        const { data: profile } = await sb
            .from('profiles')
            .select('is_pro')
            .eq('id', authSession.user.id)
            .single();

        const isPro = profile && profile.is_pro;

        if (!isPro) {
            const today = new Date().toISOString().split('T')[0];
            const { count } = await sb
                .from('interviews')
                .select('*', { count: 'exact', head: true })
                .eq('user_id', authSession.user.id)
                .gte('created_at', today);

            if (count !== null && count >= 3) {
                document.getElementById('loading').classList.add('hidden');
                document.getElementById('paywall').classList.remove('hidden');
                return;
            }
        }
    }

    try {
        const response = await fetch('/api/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: interviewType, detail1, detail2, detail3 })
        });

        if (response.status === 429) {
            document.getElementById('loading').classList.add('hidden');
            document.getElementById('paywall').classList.remove('hidden');
            return;
        }

        const data = await response.json();
        context = data.context;
        currentQuestion = data.question;
        questionNumber = 1;

        const icons = { tech: '💻', college: '🎓', job: '💼' };
        const icon = icons[interviewType] || '🎯';
        let title = '';
        if (interviewType === 'tech') title = `${detail1} at ${detail2}`;
        else if (interviewType === 'college') title = `${detail1} — ${detail2}`;
        else title = `${detail1} at ${detail2}`;

        currentSession = {
            type: interviewType,
            title: `${icon} ${title}`,
            date: new Date().toISOString(),
            context: context,
            history: [],
            scores: [],
            avgScore: null
        };

        document.getElementById('loading').classList.add('hidden');
        document.getElementById('interview').classList.remove('hidden');
        document.getElementById('interview-title').textContent = currentSession.title;

        if (data.remaining !== undefined) {
            showRemainingBanner(data.remaining);
        }

        addBubble(`Question 1 of 5:\n\n${currentQuestion}`, 'bot');
        updateProgress();

    } catch (error) {
        alert('Something went wrong! Make sure the server is running.');
        document.getElementById('loading').classList.add('hidden');
        hideAll();
        document.getElementById('survey').classList.remove('hidden');
    }
}

async function submitAnswer() {
    const answer = document.getElementById('answer-input').value.trim();
    if (!answer) {
        shake('answer-input');
        return;
    }

    addBubble(answer, 'user');
    document.getElementById('answer-input').value = '';
    document.getElementById('submit-btn').disabled = true;
    document.getElementById('submit-btn').textContent = 'Analyzing...';

    const thinking = addBubble('Analyzing your answer...', 'thinking');

    if (currentSession) {
        currentSession.history.push({
            question: currentQuestion,
            answer: answer,
            feedback: null
        });
    }

    try {
        const response = await fetch('/api/answer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                question: currentQuestion,
                answer: answer,
                context: context,
                questionNumber: questionNumber
            })
        });

        const data = await response.json();
        thinking.remove();

        addBubble(data.feedback, 'feedback');

        if (currentSession && currentSession.history.length > 0) {
            currentSession.history[currentSession.history.length - 1].feedback = data.feedback;

            try {
                const scoreLine = data.feedback.split('\n').find(l => l.includes('Score:'));
                const score = parseInt(scoreLine.match(/(\d+)\/10/)?.[1] || '7');
                currentSession.scores.push(score);
            } catch {
                currentSession.scores.push(7);
            }
        }

        if (data.nextQuestion) {
            questionNumber++;
            currentQuestion = data.nextQuestion;
            updateProgress();
            setTimeout(() => {
                addBubble(`Question ${questionNumber} of 5:\n\n${currentQuestion}`, 'bot');
                document.getElementById('submit-btn').disabled = false;
                document.getElementById('submit-btn').textContent = 'Submit Answer →';
                document.getElementById('answer-input').focus();
            }, 500);
        } else {
            if (currentSession) {
                const scores = currentSession.scores;
                currentSession.avgScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;

                const history = loadHistory();
                history.push(currentSession);
                saveHistory(history);
                renderSidebar();

                saveToDatabase(currentSession);
            }

            setTimeout(() => {
                document.getElementById('answer-box').classList.add('hidden');
                hideAll();
                document.getElementById('complete').classList.remove('hidden');
            }, 1000);
        }

    } catch (error) {
        thinking.remove();
        alert('Something went wrong! Please try again.');
        document.getElementById('submit-btn').disabled = false;
        document.getElementById('submit-btn').textContent = 'Submit Answer →';
    }
}

function addBubble(text, type) {
    const container = document.getElementById('chat-container');
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${type}`;
    bubble.textContent = text;
    container.appendChild(bubble);
    bubble.scrollIntoView({ behavior: 'smooth', block: 'end' });
    return bubble;
}

function showRemainingBanner(remaining) {
    const existing = document.getElementById('remaining-banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'remaining-banner';
    banner.className = remaining <= 1 ? 'remaining-banner warning' : 'remaining-banner';
    banner.innerHTML = remaining === 0
        ? `⚠️ This was your last free interview today! <a href="pricing.html">Upgrade to Pro →</a>`
        : `✅ You have <strong>${remaining}</strong> free interview${remaining === 1 ? '' : 's'} remaining today. <a href="pricing.html">Upgrade for unlimited →</a>`;

    document.querySelector('.main-content').insertBefore(
        banner,
        document.getElementById('interview')
    );
}

function updateProgress() {
    const percent = Math.round((questionNumber / 5) * 100);
    document.getElementById('progress-text').textContent = `Question ${questionNumber} of 5`;
    document.getElementById('progress-fill').style.width = `${percent}%`;
    document.getElementById('progress-percent').textContent = `${percent}%`;
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.metaKey) {
        const submitBtn = document.getElementById('submit-btn');
        if (submitBtn && !submitBtn.disabled) {
            submitAnswer();
        }
    }
});

// Save interview to Supabase if logged in
async function saveToDatabase(session) {
    try {
        const { data: { session: authSession } } = await sb.auth.getSession();
        if (!authSession) return;

        await sb.from('interviews').insert({
            user_id: authSession.user.id,
            type: session.type,
            title: session.title,
            context: session.context,
            history: session.history,
            scores: session.scores,
            avg_score: session.avgScore
        });
    } catch (error) {
        console.error('Could not save to database:', error);
    }
}

// Wait for auth to be ready, then render the sidebar
sb.auth.onAuthStateChange(() => {
    renderSidebar();
});

// Also render once on load (covers the logged-out case)
renderSidebar();