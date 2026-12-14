// StockMarketPrediction frontend
// Works with Spring Boot /api/stock/{symbol} and /api/forecast/{symbol}.

'use strict';
let chart = null;
let forecastChart = null;
let latest = null;
let watchlist = [];
const el = (id) => document.getElementById(id);
function money(value){
    if (value === null || value === undefined || value === '') {
        return 'Data unavailable';
    }
    const number = Number(value);
    if (!Number.isFinite(number)) {
        return 'Data unavailable';
    }
    return '$' + number.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}
function errorMessage(data, fallback){
    return data?.detail || data?.message || data?.error || fallback;
}
function readWatchlist(){
    try{
        const saved = JSON.parse(localStorage.getItem('stock-watchlist') || '[]');
        watchlist =Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : [];
    }catch(error){
        console.warn('Watchlist storage unavailable', error);
        watchlist = [];
    }
}
function saveWatchlist(){
    try{
        localStorage.setItem('stock-watchlist', JSON.stringify(watchlist));
    }catch(error){
        console.warn('Watchlist could not be saved', error);
    }
}
function renderWatchlist(){
    const container = el('watchlist');
    container.replaceChildren();
if(watchlist.length === 0){
    container.textContent = 'No stocks saved yet.';
    return;
}
for(const symbol of watchlist){
    const row = document.createElement('div');
    row.className = 'watch-entry';
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = symbol + ' ↗';
    open.addEventListener('click', () => {
        el('symbol').value = symbol;
        setView('analysis');
        loadStock();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-stock';
    remove.textContent = 'Remove '+ symbol;
    remove.addEventListener('click', () => {
        watchlist = watchlist.filter((item) => item !== symbol);
        saveWatchlist();
        renderWatchlist();
    });
    row.append(open, remove);
    container.append(row);
}
}
function setView(view){
    const views = {
        overview : ['searchPanel', 'metricsPanel', 'analysisPanel', 'advisorPanel', 'forecastPanel', 'watchPanel'],
        analysis : ['searchPanel', 'metricsPanel', 'analysisPanel', 'forecastPanel', 'advisorPanel'],
        watchlist : ['watchPanel'],
        forecast : ['searchPanel', 'metricsPanel', 'forecastPanel'],
        advisor : ['searchPanel', 'metricsPanel', 'advisorPanel']

    };
    const headings = {
        overview :['MARKET INTELLIGENCE / OVERVIEW', 'Market Dashboard'],
        analysis :['MARKET INTELLIGENCE / ANALYSIS', 'Stock Analysis'],
        watchlist :['MARKET INTELLIGENCE / WATCHLIST', 'Your Watchlist'],
        forecast :['MARKET INTELLIGENCE / FORECAST', 'Stock Prediction'],
        advisor :['MARKET INTELLIGENCE / ADVISOR', 'Buy / Sell Advisor']
    };
    const selected = views[view] ? view : 'overview';
    for (const id of ['searchPanel', 'metricsPanel', 'analysisPanel', 'advisorPanel', 'forecastPanel', 'watchPanel']){
        el(id).hidden = !views[selected].includes(id);
    }
    for (const button of document.querySelectorAll('[data-view]')){
        const active = button.dataset.view === selected;
        button.classList.toggle('active', active);
        button.setAttribute('aria-current', active ? 'page' : 'false');
    }
    document.querySelector('header .eyebrow').textContent = headings[selected][0];
    document.querySelector('header h1').textContent = headings[selected][1];
    el('status').hidden = selected === 'watchlist';
    if (latest && (selected === 'analysis' || selected === 'overview')) {
        requestAnimationFrame(() => drawChart(activeRange()));
    }
    if (forecastChart && (selected === 'forecast' || selected === 'overview')) {
        requestAnimationFrame(() => forecastChart.resize());
    }
}
function activeRange() {
    return Number(document.querySelector('.range.active')?.dataset.count || 30);
}
function movingAverage(points, index) {
    if (index < 19) {
        return null;
    }
    const window = points.slice(index - 19, index + 1);
    const sum = window.reduce((total, point) => total + Number(point.close), 0);
    return sum / 20;
}
function drawChart(count) {
    if (!latest || typeof Chart === 'undefined') {
        return;
    }
    const all = latest.points;
    const points = all.slice(-count);
    const average = all.map((point, index) => movingAverage(all, index)).slice(-count);
    if (chart) {
        chart.destroy();
    }
    chart = new Chart(el('chart'), {
        type: 'line',
        data: {
            labels: points.map((point) => point.date),
            datasets: [{
                label: 'Closing price',
                data: points.map((point) => Number(point.close)),
                borderColor: '#40d9a5',
                backgroundColor: 'rgba(64,217,165,.09)',
                fill: true,
                tension: 0.22,
                pointRadius: 0,
                borderWidth: 2.5,
            },
                {
                    label: '20-session SMA',
                    data: average,
                    borderColor: '#f2b66d',
                    borderDash: [5, 5],
                    pointRadius: 0,
                    borderWidth: 1.5,
                }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {intersect: false, mode: 'index'},
            plugins: {
                legend: {display: false},
                tooltip: {
                    callbacks: {
                        label: (context) => context.dataset.label + ': ' + money(context.parsed.y)
                    }
                }
            },
            scales: {
                x: {
                    ticks: {color: '#8194af', maxTicksLimit: 7},
                    grid: {display: false}
                },
                y: {
                    ticks: {color: '#8194af', callback: (value) => money(value)},
                    grid: {color: '#23334a'}
                }
            }
        }
    });
}
async function loadStock() {
    const symbol = el('symbol').value.trim().toUpperCase();

    if(!/^[A-Z0-9.\-]{1,15}$/.test(symbol)) {
        el('status').textContent = 'Enter a valid stock symbol';
        return;
    }
    el('search').disabled = true;
    el('status').textContent = 'Loading...'+ symbol + ' Historical prices';

    try {
        const response = await fetch('/api/stock/' + encodeURIComponent(symbol));
        const data = await response.json();

        if (!response.ok) {
            throw new Error(errorMessage(data, 'Unable to load stock data'));
        }
        if (!Array.isArray(data.points) || data.points.length === 0) {
            throw new Error('The stock API returned no historical prices');
        }
        latest = data;
        el('forecastResults').hidden = true;
        el('forecastStatus').textContent = 'Ready to forecast ' + data.symbol + '.';
        el('status').textContent = (data.source || 'Historical data') + ' · As of ' + data.asOf;
        el('price').textContent = money(data.price);
        el('high').textContent = money(data.high);
        el('low').textContent = money(data.low);
        el('sma').textContent = money(data.sma20);
        const change = Number(data.change);
        const percent = Number(data.changePercent);
        const changeLabel = Number.isFinite(change) && Number.isFinite(percent)
            ? (change >= 0 ? '+' : '') + change.toFixed(2) + ' USD (' + (percent >= 0 ? '+' : '') + percent.toFixed(2)
            + '%) vs previous price'
            : 'Daily change unavailable.';
        el('change').textContent = changeLabel;
        el('change').className = change >= 0 ? 'positive' : 'negative';
        el('chartSymbol').textContent = data.symbol;
        el('asof').textContent = 'Daily closing prices · as of ' + data.asOf;
        el('trend').textContent = (data.trend || 'Unknown') + ' historical trend';
        el('analysis').textContent = data.analysis || 'Historical analysis unavailable.';
        drawChart(activeRange());
    } catch (error){
        el('status').textContent = 'Unable to load ' + symbol + ': ' + error.message;
    }finally{
        el('search').disabled = false;
    }
    }
    const companies =[
        ['AAPL', 'Apple', 'Technology'],
        ['MSFT', 'Microsoft', 'Technology'],
        ['NVDA', 'NVIDIA','Technology'],
        ['GOOGL', 'Alphabet','Technology'],
        ['META', 'Meta Platforms', 'Technology'],
        ['ORCL','Oracle', 'Technology'],
        ['CRM','Salesforce','Technology'],
        ['ADBE','Adobe','Technology'],
        ['IBM','IBM','Technology'],
        ['INTC','Intel','Technology'],
        ['AMD','Advanced Micro Devices', 'Technology'],
        ['CSCO','Cisco','Technology'],
        ['AVGO','Broadcom','Technology'],
        ['PLTR','Palantir','Technology'],
        ['AMZN','Amazon','Consumer'],
        ['TSLA','Tesla','Consumer']
    ];
    function initializeDirectory() {
        const sector = el('sector');
        const industries = [...new Set(companies.map((company) => company[2]))].sort();
        for (const industry of industries) {
            const option = document.createElement('option');
            option.value = industry;
            option.textContent = industry;
            sector.append(option);}
        sector.addEventListener('change', renderCompanies);
        el('companySearch').addEventListener('input', renderCompanies);
        renderCompanies();}
    function renderCompanies() {//renderCompanies() display the companies
        const term = el('companySearch').value.trim().toLowerCase();
        const industry = el('sector').value;
        const container = el('companyList');
        container.replaceChildren();
        const matches = companies.filter((company) => {
            const sectorMatches = industry === 'all' || company[2] === industry;
            const textMatches = company[0].toLowerCase().includes(term) || company[1].toLowerCase().includes(term);
            return sectorMatches && textMatches;
        });
        for (const [ticker, name, category] of matches) {
            const button = document.createElement('button');
            const title = document.createElement('strong');//Strong make the title bold
            const detail = document.createElement('small');
            button.type = 'button';
            button.className = 'company-item';
            title.textContent = ticker + ' · ' + name;
            detail.textContent = category;
            button.append(title, detail);
            button.addEventListener('click', () => {
                el('symbol').value = ticker;
                setView('analysis');
                loadStock();});
            container.append(button);
        }
        if (matches.length === 0) {
            container.textContent = 'No companies match your search.';
        }
    }
    function addChat(message, role) {//chatbot
        const item = document.createElement('div');
        item.className = 'chatmsg ' + role;
        item.textContent = message;
        el('chatMessages').append(item);
        el('chatMessages').scrollTop = el('chatMessages').scrollHeight;
    }
    function advisorReply(question) {
        const text = question.toLowerCase();
        const caution = 'Educational information only; not personalized financial advice or a trade recommendation.';
        if (/hello|^hi\b|help/.test(text)) {
            return 'Ask about buying, selling, holding, risk, or moving averages. Load a stock for company-specific observations. '
            + caution;
        }
        if (!latest) {
            return 'Load a stock first to receive historical-data analysis. ' + caution;}
        const price = Number(latest.price);
        const average = Number(latest.sma20);
        const percent = Number(latest.changePercent);
        const relation = price > average ? 'above' : price < average ? 'below' : 'equal to';
        const snapshot = latest.symbol + ' closed at ' + money(price) + ' on ' + latest.asOf + ', '
        + relation + ' its moving average (' + money(average) + '). Previous-session change: '
        + (Number.isFinite(percent) ? percent.toFixed(2) + '%' : 'unavailable') + '.';
        if (/buy|purchase|entry|invest/.test(text)) {
            return snapshot + '\nBUY CHECKLIST: Examine valuation, earnings, financial health, diversification, and downside risk. A rising trend alone is not a reason to buy.\n' + caution;
        }
        if (/sell|exit|profit|stop.loss/.test(text)) {
            return snapshot + '\nSELL CHECKLIST: Revisit your investment thesis, concentration, taxes, and liquidity needs. A falling trend alone is not a reason to sell.\n' + caution;
        }
        if (/hold|wait/.test(text)) {
            return snapshot + '\nHOLD CHECKLIST: Reassess investment objectives, fundamentals, risk tolerance, and time horizon.\n' + caution;
        }
        if (/risk|safe|loss|volatil|diversif/.test(text)) {
            return snapshot +
            '\nRISKS: Prices can fall unexpectedly. Consider company fundamentals, volatility, concentration, and the limits of delayed data.\n' + caution;
        }
        if (/trend|average|sma|technical|predict|forecast|up|down/.test(text)) {
            return snapshot + '\nTREND: ' + latest.trend + '. The moving average is a historical indicator, not a reliable future-price forecast.\n' + caution;
        }//From 361<- will be in the Canvas and also CSS
        return snapshot + '\nAsk about buying, selling, holding, risk, or the historical trend. ' + caution;
    }
    // Accept either the original ForecastService JSON or the simpler ForecastController JSON.
    function normalizePredictions(result, lastDate) {
        const entries = Array.isArray(result.predictions)
            ? result.predictions
            : Array.isArray(result.forecast)
                ? result.forecast
                : [];
    
        const start = new Date(lastDate + 'T12:00:00');
        let cursor = new Date(start);
    
        function nextWeekday() {
            do {
                cursor.setDate(cursor.getDate() + 1);
            } while (cursor.getDay() === 0 || cursor.getDay() === 6);
    
            const year = cursor.getFullYear();
            const month = String(cursor.getMonth() + 1).padStart(2, '0');
            const day = String(cursor.getDate()).padStart(2, '0');
            return year + '-' + month + '-' + day;
        }
    
        return entries.map((entry) => {
            const date = nextWeekday();
            const rawPrice = entry.predictedClose ?? entry.predictedPrice;
            const price = rawPrice === null || rawPrice === undefined || rawPrice === ''
                ? NaN
                : Number(rawPrice);
    
            return {
                date: entry.date || date,
                predictedClose: Number.isFinite(price) ? price : null
            };
        });
    }
    
    function buildForecastTable(predictions) {
        const table = document.createElement('table');
        table.className = 'prediction-table';
    
        const heading = document.createElement('tr');
    
        for (const title of ['Future session', 'Predicted closing price']) {
            const cell = document.createElement('th');
            cell.textContent = title;
            heading.append(cell);
        }
    
        table.append(heading);
    
        for (const prediction of predictions) {
            const row = document.createElement('tr');
            const dateCell = document.createElement('td');
            const priceCell = document.createElement('td');
            dateCell.textContent = prediction.date;
            priceCell.textContent = money(prediction.predictedClose);
            row.append(dateCell, priceCell);
            table.append(row);
        }
    
        el('forecastTable').replaceChildren(table);
    }
    
    function drawForecast(predictions) {
        if (typeof Chart === 'undefined') {
            throw new Error('Chart.js did not load. Check your internet connection.');
        }
    
        const history = latest.points.slice(-30);
        const labels = history.map((point) => point.date).concat(predictions.map((point) => point.date));
        const actual = history.map((point) => Number(point.close)).concat(Array(predictions.length).fill(null));
        const predicted = Array(history.length - 1).fill(null)
            .concat([Number(history[history.length - 1].close)])
            .concat(predictions.map((point) => point.predictedClose));
    
        if (forecastChart) {
            forecastChart.destroy();
        }
    
        forecastChart = new Chart(el('forecastChart'), {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Historical close',
                        data: actual,
                        borderColor: '#40d9a5',
                        pointRadius: 0,
                        borderWidth: 2
                    },
                    {
                        label: 'Experimental forecast',
                        data: predicted,
                        borderColor: '#f2b66d',
                        borderDash: [7, 4],
                        pointRadius: 3,
                        borderWidth: 2
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#b7c7dd' } }
                },
                scales: {
                    x: {
                        ticks: { color: '#8194af', maxTicksLimit: 8 },
                        grid: { display: false }
                    },
                    y: {
                        ticks: { color: '#8194af' },
                        grid: { color: '#23334a' }
                    }
                }
            }
        });
    }
    
    async function generateForecast() {
        if (!latest) {
            el('forecastStatus').textContent = 'Load a stock first.';
            return;
        }
    
        const symbol = latest.symbol;
        const days = Number(el('forecastDays').value);
        el('predictButton').disabled = true;
        el('forecastStatus').textContent = 'Calculating forecast...';
    
        try {
            const url = '/api/forecast/' + encodeURIComponent(symbol) + '?days=' + days;
            const response = await fetch(url);
            const result = await response.json();
    
            if (!response.ok) {
                throw new Error(errorMessage(result, 'Forecast endpoint unavailable'));
            }
    
            if (!latest || latest.symbol !== symbol) {
                throw new Error('The selected stock changed. Generate the forecast again.');
            }
    
            const predictions = normalizePredictions(result, result.asOf || latest.asOf);
    
            if (predictions.length === 0) {
                throw new Error('The backend returned no forecast rows.');
            }
    
            const valid = predictions.filter((item) => item.predictedClose !== null);
    
            if (valid.length === 0) {
                throw new Error('The backend returned no numeric predicted prices. Check the forecast JSON.');
            }
    
            el('forecastResults').hidden = false;
            el('forecastMAE').textContent = money(result.validationMAE);
            el('baselineMAE').textContent = money(result.naiveValidationMAE);
            el('forecastWarning').textContent = (result.method || result.model || 'Linear regression') + '. ' + (result.warning || result.disclaimer || 'Educational estimates only; not financial advice.');
    
            buildForecastTable(predictions);
            drawForecast(predictions);
    
            el('forecastStatus').textContent = 'Forecast for ' + symbol + ' · based on historical data as of ' + (result.asOf || latest.asOf) + ' · not live';
        } catch (error) {
            el('forecastStatus').textContent = 'Forecast unavailable: ' + error.message;
        } finally {
            el('predictButton').disabled = false;
        }
    }
    
    // Register all buttons only after the HTML document has loaded.
    function initialize() {
        readWatchlist();
        renderWatchlist();
        initializeDirectory();
    
        for (const button of document.querySelectorAll('[data-view]')) {
            button.addEventListener('click', () => setView(button.dataset.view));
        }
    
        el('search').addEventListener('click', loadStock);
    
        el('symbol').addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                loadStock();
            }
        });
    
        for (const button of document.querySelectorAll('[data-symbol]')) {
            button.addEventListener('click', () => {
                el('symbol').value = button.dataset.symbol;
                loadStock();
            });
        }
    
        for (const button of document.querySelectorAll('.range')) {
            button.addEventListener('click', () => {
                for (const item of document.querySelectorAll('.range')) {
                    item.classList.remove('active');
                }
                button.classList.add('active');
                drawChart(activeRange());
            });
        }
    
        el('addwatch').addEventListener('click', () => {
            if (!latest) {
                el('status').textContent = 'Load a stock before adding it to the watchlist.';
                return;
            }
    
            if (!watchlist.includes(latest.symbol)) {
                watchlist.push(latest.symbol);
                saveWatchlist();
                renderWatchlist();
            }
        });
    
        el('advisorForm').addEventListener('submit', (event) => {
            event.preventDefault();
            const input = el('advisorQuestion');
            const question = input.value.trim();
    
            if (!question) {
                return;
            }
    
            addChat(question, 'user');
            addChat(advisorReply(question), 'bot');
            input.value = '';
        });
    
        for (const button of document.querySelectorAll('[data-prompt]')) {
            button.addEventListener('click', () => {
                setView('advisor');
                addChat(button.dataset.prompt, 'user');
                addChat(advisorReply(button.dataset.prompt), 'bot');
            });
        }
    
        el('predictButton').addEventListener('click', generateForecast);
        setView('overview');
        loadStock();
    }
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        initialize();
    }