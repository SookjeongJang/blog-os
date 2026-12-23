const API_URL = "https://script.google.com/macros/s/AKfycbwCOyxrS93IRXDM-bKdmVeo2okUo_CudJx5GD0USHVZfy2JXOeLPEfOXdEMjvQpq89TPg/exec";

let ideas = JSON.parse(localStorage.getItem('blogos_planned_ideas') || '[]');
let activeCategory = '전체';
let drafts = JSON.parse(localStorage.getItem('blogos_drafts') || '[]');
let currentDraftId = null;
let liveTopics = JSON.parse(localStorage.getItem('blogos_live_topics') || '[]');
let lastFactCheckResult = null;
let lastFactCheckProblems = [];
let lastVerifyWasRecheck = false;

const panels = {
  home: document.getElementById('homePanel'),
  finder: document.getElementById('finderPanel'),
  ideas: document.getElementById('ideasPanel'),
  writer: document.getElementById('writerPanel'),
  preview: document.getElementById('previewPanel'),
  content: document.getElementById('contentPanel')
};

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
}



let currentView = 'home';
let writerReturnView = 'home';
let writerReturnScroll = 0;

function rememberWriterOrigin() {
  writerReturnView = currentView;
  writerReturnScroll = window.scrollY;
}

function returnFromWriter() {
  showView(writerReturnView);

  requestAnimationFrame(() => {
    window.scrollTo({
      top: writerReturnScroll,
      behavior: 'instant'
    });
  });
}




function showView(view) {
    currentView = view;
  Object.entries(panels).forEach(([key,panel]) => panel.classList.toggle('active', key === view));
  const isHome = view === 'home';
  document.getElementById('homeView').classList.toggle('hidden', !isHome);
  document.getElementById('statsView').classList.toggle('hidden', !isHome);

  document.querySelectorAll('.nav-item').forEach(btn => {
    const navView = (view === 'writer' || view === 'preview') ? 'content' : view;
    btn.classList.toggle('active', btn.dataset.view === navView);
  });

  if (view === 'content') renderDraft();
  if (view === 'writer') updatePublishButton();
  
  window.scrollTo({top:0,behavior:'instant'});
}

function updatePublishButton() {
  const btn = document.getElementById('publishDraftBtn');

  if (!btn) return;

  const item = drafts.find(
    draft => draft.id === currentDraftId
  );

  btn.disabled = !item;

  btn.textContent =
    item?.status === '발행완료'
      ? '🔗 발행 링크 수정'
      : '🔗 발행하기 (링크 저장)';
}

function escapeHtml(v) {
  return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
}

function normalizeIdea(row,index) {
  return {
    id:index,
    category:String(row['카테고리']||'기타').trim(),
    title:String(row['제목']||'제목 없음').trim(),
    subtitle:String(row['서브제목']||'').trim(),
    point:String(row['포인트']||'').trim(),
    status:String(row['상태']||'대기').trim(),
    priority:Number(row['우선순위'])||99
  };
}

function ideaCard(i) {
  const existing = findExistingTopic(i.title);
  const similar = existing ? null : findSimilarTopic(i.title);

  const status = existing
    ? (existing.status || '초안')
    : '미작성';

  let action = `
    <button class="small-btn primary"
      onclick="startWriting(${i.id})">
      글 작성
    </button>`;

  if (existing && existing.id) {
    if (
      existing.status === '발행완료' &&
      existing.publishedUrl
    ) {
      action = `
        <a class="small-btn"
          href="${escapeHtml(existing.publishedUrl)}"
          target="_blank"
          rel="noopener noreferrer">
          발행 글 보기 ↗
        </a>`;
    } else {
      const buttonText =
        status === '검증중' ? '이어서 검증' :
        status === '발행대기' ? '발행 준비' :
        '이어서 작성';

      action = `
        <button class="small-btn primary"
          onclick="continueDraft(${existing.id})">
          ${buttonText}
        </button>`;
    }
  }

  const similarNotice = similar
    ? `<div class="similar-topic-notice">
        ⚠️ 유사한 제목이 있어요 (${similar.similarity}%)
        <br>
        ${escapeHtml(similar.title)}
        <br>
        상태: ${escapeHtml(similar.status || '초안')}
      </div>`
    : '';

  return `<article class="idea-card">
    <div class="idea-top">
      <div>
        <div class="tag-row">
          <span class="tag">
            ${escapeHtml(i.category)}
          </span>
          <span class="tag">
            ${escapeHtml(status)}
          </span>
        </div>

        <h4>${escapeHtml(i.title)}</h4>

        ${i.subtitle
          ? `<div class="subtitle">
              ${escapeHtml(i.subtitle)}
            </div>`
          : ''}
      </div>

      <div class="priority">
        ${i.priority === 99 ? '-' : i.priority}
      </div>
    </div>

    <p>${escapeHtml(
      i.point || '핵심 포인트가 아직 입력되지 않았어요.'
    )}</p>

    ${similarNotice}

    <div class="topic-actions">
      ${action}
    </div>
  </article>`;
}

/* 홈 화면 운영 현황 통계 */
function renderDashboardStats() {
  document.getElementById('ideaCount').textContent =
    liveTopics.length;

  document.getElementById('waitingCount').textContent =
    drafts.filter(item =>
      item.status !== '발행완료'
    ).length;

  document.getElementById('priorityCount').textContent =
    drafts.filter(item =>
      item.status === '발행완료'
    ).length;
}
function renderIdeas() {
  const sorted=[...ideas].sort((a,b)=>a.priority-b.priority||a.title.localeCompare(b.title,'ko'));
  renderDashboardStats();

  const filtered=activeCategory==='전체'?sorted:sorted.filter(i=>i.category===activeCategory);
  document.getElementById('allIdeas').innerHTML=filtered.map(ideaCard).join('')||'<div class="empty-card">해당 카테고리의 글감이 없어요.</div>';

  const cats=['전체',...new Set(ideas.map(i=>i.category))];
  document.getElementById('categoryFilters').innerHTML=cats.map(c=>`<button class="filter-chip ${activeCategory===c?'active':''}" onclick="setCategory('${encodeURIComponent(c)}')">${escapeHtml(c)}</button>`).join('');
}

window.setCategory=function(encoded) {
  activeCategory=decodeURIComponent(encoded);
  renderIdeas();
};


window.startWriting = function(id) {
  const item = ideas.find(i => i.id === id);
  if (!item) return;

  rememberWriterOrigin();
  resetCleanHtml();
  
document.getElementById('writerPermalink').value = '';
document.getElementById('writerPermalink').readOnly = false;


  currentDraftId = null;
  lastFactCheckResult = null;
  lastFactCheckProblems = [];
  lastVerifyWasRecheck = false;

  window.currentSourceUrl = '';
  window.currentSourceName = '';

  document.getElementById('writerCategory').value = item.category;
  document.getElementById('writerTitle').value = item.title;
  document.getElementById('writerPoint').value = item.point;
  document.getElementById('writerHtml').value = '';

  document
    .getElementById('factCheckBox')
    ?.classList.add('hidden');

  document
    .getElementById('factFixActions')
    ?.classList.add('hidden');

  document
    .getElementById('publishCheckBox')
    ?.classList.add('hidden');

  hideAiError();
  showView('writer');
};

function getWriterDraft() {
  return {
    category: document.getElementById('writerCategory').value.trim(),
    title: document.getElementById('writerTitle').value.trim(),
    permalink: document.getElementById('writerPermalink').value.trim(),
    point: document.getElementById('writerPoint').value.trim(),
    html: document.getElementById('writerHtml').value.trim(),

    source_url: window.currentSourceUrl || '',
    source_name: window.currentSourceName || ''
  };
}


function getRelatedPublishedDrafts() {
  const current = getWriterDraft();

  const currentItem = currentDraftId
    ? drafts.find(item => item.id === currentDraftId)
    : null;

  const parentId = currentItem?.parentDraftId || null;

  const currentWords = [
    current.category,
    current.title,
    current.point
  ]
    .join(' ')
    .toLowerCase()
    .split(/[\s,/·]+/)
    .filter(word => word.length >= 2);

  const published = drafts.filter(item =>
    item.status === '발행완료' &&
    item.publishedUrl &&
    item.id !== currentDraftId
  );

  const parentPost = parentId
    ? published.find(item => item.id === parentId)
    : null;

  const relatedPosts = published
    .filter(item => item.id !== parentId)
    .map(item => {
      const targetText = [
        item.category,
        item.title,
        item.point
      ]
        .join(' ')
        .toLowerCase();

      const score = currentWords.reduce(
        (total, word) =>
          targetText.includes(word)
            ? total + 1
            : total,
        0
      );

      return {
        ...item,
        relatedScore: score
      };
    })
    .filter(item => item.relatedScore > 0)
    .sort(
      (a, b) =>
        b.relatedScore - a.relatedScore
    );

  const result = [];

  if (parentPost) {
    result.push({
      ...parentPost,
      isParentPost: true
    });
  }

  result.push(...relatedPosts);

  return result.slice(0, 3);
}

/*관련 발행글 추천 박스를 실제로 채우는 함수*/
function renderRelatedPublishedDrafts() {
  const box = document.getElementById('relatedPostsBox');
  const list = document.getElementById('relatedPostsList');

  if (!box || !list) return;

  const related = getRelatedPublishedDrafts();

  if (!related.length) {
    list.innerHTML = '';
    box.classList.add('hidden');
    return;
  }

  list.innerHTML = related.map(item => `
    <div class="related-post-item">
      <div>
        <strong>${escapeHtml(item.title || '제목 없음')}</strong>
        <small>
          ${item.isParentPost ? '이전 글 · ' : ''}
          ${escapeHtml(item.category || '기타')}
        </small>
      </div>

      <button
        class="small-btn"
        onclick="insertRelatedPost('${item.id}')"
      >
        글에 넣기
      </button>
    </div>
  `).join('');

  box.classList.remove('hidden');
}
/*초안 만들기 버튼*/
function renderNextPostIdeas() {
  const box = document.getElementById('nextPostIdeasBox');
  const list = document.getElementById('nextPostIdeasList');
  const html = document.getElementById('writerHtml')?.value || '';

  if (!box || !list) return;

  // 현재 글 HTML을 임시로 읽기
  const temp = document.createElement('div');
  temp.innerHTML = html;

  // AI가 만든 "다음 글" 영역 찾기
  const seriesNext = temp.querySelector('.series-next');

  if (!seriesNext) {
    list.innerHTML = '';
    box.classList.add('hidden');
    return;
  }

// 다음 글 영역에서 실제 추천 제목만 수집
const candidates = [
  ...seriesNext.querySelectorAll('a, li')
]
  .map(el => el.textContent.trim())
  .filter(text =>
    text &&
    text.length >= 5 &&
    text.length <= 120
  );

// 중복 제거 및 이미 발행된 글 제외
const normalizeTitle = title =>
  String(title || '')
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();

const publishedTitles = new Set(
  drafts
    .filter(item =>
      item.status === '발행완료' &&
      item.publishedUrl
    )
    .map(item => normalizeTitle(item.title))
);

const ideas = [...new Set(candidates)]
  .filter(title =>
    !publishedTitles.has(normalizeTitle(title))
  )
  .slice(0, 3);

  
  if (!ideas.length) {
    list.innerHTML = '';
    box.classList.add('hidden');
    return;
  }

  list.innerHTML = ideas.map((title, index) => `
    <div class="related-post-item">
      <div>
        <strong>${escapeHtml(title)}</strong>
        <small>다음 글 추천</small>
      </div>

      <button
        class="small-btn"
        onclick="createNextPostDraft(${index})"
      >
        초안 만들기
      </button>
    </div>
  `).join('');

  // 나중에 버튼에서 사용
  window.nextPostIdeas = ideas;

  box.classList.remove('hidden');
}

/*초안 만들기 버튼이 실제로 새 초안을 저장하도록 함수*/
function createNextPostDraft(index) {
  const title = window.nextPostIdeas?.[index];

  if (!title) {
    alert('추천 글 제목을 찾지 못했어요.');
    return;
  }

  const current = getWriterDraft();

  const newDraft = {
    id: `draft_${Date.now()}`,
    category: current.category || '기타',
    title: title,
    point: `${current.title || '현재 글'}에서 이어지는 다음 글`,
    html: '',
    status: '초안',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),

    // 현재 글과 연결 관계 저장
    parentDraftId: currentDraftId || null,
    parentTitle: current.title || ''
  };

  drafts.unshift(newDraft);

  localStorage.setItem(
    'blogos_drafts',
    JSON.stringify(drafts)
  );

  renderDraft();

  alert('다음 글이 새 초안으로 저장됐어요 🌱');
}

/*글에 넣기 버튼 기능 추가*/
window.insertRelatedPost = function(id) {
  const item = drafts.find(
    draft =>
      draft.id === id &&
      draft.status === '발행완료' &&
      draft.publishedUrl
  );

  if (!item) {
    alert('발행된 글 정보를 찾지 못했어요.');
    return;
  }

  const editor = document.getElementById('writerHtml');

  if (!editor) return;

  const block = `

<div class="related-button">
  <a href="${escapeHtml(item.publishedUrl)}" target="_blank" rel="noopener noreferrer">
    ${escapeHtml(item.title)} →
  </a>
</div>
`;

  const html = editor.value.trim();
  
  const temp = document.createElement('div');
  temp.innerHTML = html;
  
  const seriesNext = temp.querySelector('.series-next');
  
  if (seriesNext) {
    seriesNext.insertAdjacentHTML('beforebegin', block);
    editor.value = temp.innerHTML.trim();
  } else {
    editor.value = `${html}\n${block}`.trim();
  }

  showToast('관련 글을 본문에 넣었어요 🔗');
};


function saveDraft() {
  const current = getWriterDraft();

  if (!current.title.trim()) {
    alert('제목이 없어요.');
    return;
  }

  // 기존 발행글의 퍼머링크 보호
  const existing = drafts.find(
    item => item.id === currentDraftId
  );


if (existing?.status === '발행완료') {
  current.permalink = existing.permalink || '';

  if (existing.publishedUrl) {
    try {
      const path = new URL(existing.publishedUrl).pathname;
      const match = path.match(/\/([^/]+)\.html$/i);

      if (match) {
        current.permalink = match[1];
      }
    } catch (error) {
      console.error(error);
    }
  }

  document.getElementById('writerPermalink').value =
    current.permalink;
}


// 퍼머링크 형식 검사
if (
  existing?.status !== '발행완료' &&
  current.permalink &&
  !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(current.permalink)
) {
  alert('퍼머링크는 영문 소문자, 숫자, 하이픈(-)만 사용해 주세요.');

  document.getElementById('writerPermalink').focus();
  return;
}


  const now = new Date().toISOString();

  if (currentDraftId) {
    drafts = drafts.map(item =>
      item.id === currentDraftId
        ? {
            ...item,
            ...current,
            updatedAt: now
          }
        : item
    );
  } else {
    const newDraft = {
      id: `draft_${Date.now()}`,
      ...current,
      createdAt: now,
      updatedAt: now,
      status: '초안'
    };

    drafts.unshift(newDraft);
    currentDraftId = newDraft.id;
  }

  localStorage.setItem(
    'blogos_drafts',
    JSON.stringify(drafts)
  );

updatePublishButton();

renderDraft();

showToast('초안을 저장했어요');
}


function updateCurrentDraftStatus(status) {
  if (!currentDraftId) return;

  drafts = drafts.map(item =>
    item.id === currentDraftId
      ? {
          ...item,
          status,
          updatedAt: new Date().toISOString()
        }
      : item
  );

  localStorage.setItem(
    'blogos_drafts',
    JSON.stringify(drafts)
  );
}

/* 콘텐츠 카테고리 자동 추출 */
function renderDraftCategories() {
  const select = document.getElementById('draftCategoryFilter');

  if (!select) return;

  const selected = select.value || 'all';

  const categories = [...new Set(
    drafts.map(item =>
      String(item.category || '').trim() || '기타'
    )
  )].sort((a, b) => a.localeCompare(b, 'ko'));

  select.replaceChildren(
    new Option('전체 카테고리', 'all')
  );

  categories.forEach(category => {
    select.add(new Option(category, category));
  });

  select.value = categories.includes(selected)
    ? selected
    : 'all';
}

/* 콘텐츠 관리 현황 집계 */
function renderContentOverview() {
  const total = drafts.length;

  const published = drafts.filter(
    item => item.status === '발행완료'
  ).length;

  const writing = total - published;

  document.getElementById('contentTotalCount').textContent =
    total.toLocaleString('ko-KR');

  document.getElementById('contentWritingCount').textContent =
    writing.toLocaleString('ko-KR');

  document.getElementById('contentPublishedCount').textContent =
    published.toLocaleString('ko-KR');

  const selected =
    document.getElementById('draftStatusFilter')?.value || 'all';

  document.querySelectorAll('.content-stat').forEach(btn => {
    const active =
      btn.dataset.status === selected ||
      (
        btn.dataset.status === 'writing' &&
        ['초안', '검증중', '발행대기'].includes(selected)
      );

    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}


/* 콘텐츠 현황 카드 클릭 */
document.querySelectorAll('.content-stat').forEach(btn => {
  btn.addEventListener('click', () => {
    const filter = document.getElementById('draftStatusFilter');

    if (!filter) return;

    filter.value = btn.dataset.status;

    renderDraft();
  });
});

function renderDraft() {
  renderDashboardStats();
  renderLiveTopics();
  renderIdeas();
  renderContentOverview();
  renderDraftCategories();
  
  const card = document.getElementById('draftCard');
  const empty = document.getElementById('draftEmpty');

  if (!Array.isArray(drafts) || !drafts.length) {
    card.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');

/* 콘텐츠 검색 및 상태별 필터 */
const keyword = (
  document.getElementById('draftSearch')?.value || ''
).trim().toLowerCase();

const statusFilter =
  document.getElementById('draftStatusFilter')?.value || 'all';

const categoryFilter =
document.getElementById('draftCategoryFilter')?.value || 'all';

const filteredDrafts = drafts.filter(item => {
  const searchText = [
    item.title,
    item.category,
    item.point
  ].join(' ').toLowerCase();

  const matchesKeyword = searchText.includes(keyword);

const matchesStatus =
  statusFilter === 'all' ||
  (
    statusFilter === 'writing' &&
    item.status !== '발행완료'
  ) ||
  (item.status || '초안') === statusFilter;

const matchesCategory =
  categoryFilter === 'all' ||
  (String(item.category || '').trim() || '기타') === categoryFilter;

return matchesKeyword && matchesStatus && matchesCategory;
});

const sortedDrafts = [...filteredDrafts].sort(
  (a, b) =>
    new Date(b.updatedAt || 0) -
    new Date(a.updatedAt || 0)
);

if (!sortedDrafts.length) {
  card.innerHTML = `
    <div class="idea-card" style="text-align:center;padding:30px">
      <p>검색 조건에 맞는 글이 없어요.</p>
    </div>
  `;
  return;
}

  card.innerHTML = sortedDrafts.map(item => {
    const updated = item.updatedAt
      ? new Date(item.updatedAt).toLocaleString('ko-KR', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '';

/*2026-9-6 -업데이트 “나를 parentDraftId로 가지고 있는 후속글 중에서
이미 발행완료 + URL 저장된 글이 있나?” 를 찾아주는 거야.*/
    
    const publishedChild = drafts.find(draft =>
      draft.parentDraftId === item.id &&
      draft.status === '발행완료' &&
      draft.publishedUrl
    );    
    
    return `
      <article class="idea-card draft-list-card">

        <div class="idea-top">
          <div>
            <div class="tag-row">
              <span class="tag">
                ${escapeHtml(item.category || '기타')}
              </span>

              <span class="tag">
                ${escapeHtml(item.status || '초안')}
              </span>
            </div>

            <h4>
              ${escapeHtml(item.title || '제목 없음')}
            </h4>
          </div>
        </div>

        ${
          item.point
            ? `<p>${escapeHtml(item.point)}</p>`
            : ''
        }

        ${
          updated
            ? `<small class="draft-updated">
                 마지막 수정 ${escapeHtml(updated)}
               </small>`
            : ''
        }

<div class="topic-actions">
  <button
    class="small-btn primary"
    onclick="continueDraft('${item.id}')"
  >
    계속 작성
  </button>

  ${
    item.status === '발행대기'
      ? `
        <button
          class="small-btn"
          onclick="markDraftPublished('${item.id}')"
        >
          발행 완료
        </button>
      `
      : ''
  }
${
  item.status === '발행완료' && item.publishedUrl
    ? `
      <a
        class="small-btn"
        href="${escapeHtml(item.publishedUrl)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        발행 글 보기 ↗
      </a>
    `
    : ''
}

${
  publishedChild
    ? `
      <button
        class="small-btn"
        onclick="connectNextPost('${item.id}', '${publishedChild.id}')"
      >
        🌱 다음 글 연결하기
      </button>
    `
    : ''
}
  <button
    class="small-btn"
    onclick="deleteDraft('${item.id}')"
  >
    삭제
  </button>
</div>

      </article>
    `;
  }).join('');
}

window.markDraftPublished = function(id) {
  const item = drafts.find(
    draft => draft.id === id
  );

  if (!item) return;

  const url = prompt(
    '발행한 글 주소를 붙여넣어 주세요.',
    item.publishedUrl || ''
  );

  if (url === null) return;

  const cleanUrl = url.trim();

  if (!cleanUrl) {
    alert('발행 URL을 입력해 주세요.');
    return;
  }

  drafts = drafts.map(draft =>
    draft.id === id
      ? {
          ...draft,
          status: '발행완료',
          publishedUrl: cleanUrl,
          publishedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      : draft
  );

  localStorage.setItem(
    'blogos_drafts',
    JSON.stringify(drafts)
  );

  renderDraft();

  showToast('발행완료로 저장했어요 🎉');
};

document.getElementById('publishDraftBtn')
  ?.addEventListener('click', () => {

    if (!currentDraftId) {
      alert('먼저 초안을 저장해 주세요.');
      return;
    }

    window.markDraftPublished(currentDraftId);

    updatePublishButton();

  });

window.connectNextPost = function(parentId, childId) {
  const parent = drafts.find(item => item.id === parentId);
  const child = drafts.find(item => item.id === childId);

  if (!parent || !child || !child.publishedUrl) {
    alert('연결할 후속글 정보를 찾지 못했어요.');
    return;
  }

  const block = `
<div class="related-button">
  <a href="${escapeHtml(child.publishedUrl)}" target="_blank" rel="noopener noreferrer">
    다음 글 보기 → ${escapeHtml(child.title)}
  </a>
</div>
  `.trim();

  navigator.clipboard.writeText(block)
    .then(() => {
      showToast('원글에 넣을 다음 글 버튼 HTML을 복사했어요 🌱');
    })
    .catch(() => {
      alert('복사에 실패했어요.');
    });
};

window.continueDraft = function(id) {
  const item = drafts.find(
    draft => draft.id === id
  );


if (!item) return;

rememberWriterOrigin();
resetCleanHtml();

currentDraftId = item.id;

window.currentSourceUrl = item.source_url || '';
window.currentSourceName = item.source_name || '';
  
  document.getElementById('writerCategory').value =
    item.category || '';

  document.getElementById('writerTitle').value =
    item.title || '';

  
// 저장된 퍼머링크 불러오기
const permalinkInput =
  document.getElementById('writerPermalink');

permalinkInput.value = item.permalink || '';
permalinkInput.readOnly = item.status === '발행완료';

// 기존 발행글의 실제 주소에서 퍼머링크 가져오기
if (item.status === '발행완료' && item.publishedUrl) {
  try {
    const path = new URL(item.publishedUrl).pathname;
    const match = path.match(/\/([^/]+)\.html$/i);

    if (match) {
      permalinkInput.value = match[1];
    }
  } catch (error) {
    console.error(error);
  }
}


  document.getElementById('writerPoint').value =
    item.point || '';

  document.getElementById('writerHtml').value =
    item.html || '';

  lastFactCheckResult = null;
  lastFactCheckProblems = [];
  lastVerifyWasRecheck = false;

  document
    .getElementById('factCheckBox')
    ?.classList.add('hidden');

  document
    .getElementById('publishCheckBox')
    ?.classList.add('hidden');

  hideAiError();
  showView('writer');
  renderRelatedPublishedDrafts();
  renderNextPostIdeas();
};


window.deleteDraft = function(id) {
  const ok = confirm(
    '이 초안을 삭제할까요?'
  );

  if (!ok) return;

  drafts = drafts.filter(
    draft => draft.id !== id
  );

  if (currentDraftId === id) {
    currentDraftId = null;
  }

  localStorage.setItem(
    'blogos_drafts',
    JSON.stringify(drafts)
  );

  renderDraft();

  showToast('초안을 삭제했어요');
};

function renderPreview() {
  const draft = getWriterDraft();

  document.getElementById('previewCategory').textContent =
    draft.category || '기타';

  document.getElementById('previewTitle').textContent =
    draft.title || '제목 없음';

  document.getElementById('previewPoint').textContent =
    draft.point || '';

  document.getElementById('previewHtml').innerHTML =
    draft.html || '<p>HTML 본문이 아직 없어요.</p>';
}

function setAiLoading(on) {
  const btn=document.getElementById('generateAiBtn');
  btn.disabled=on;
  btn.textContent=on?'생성 중...':'AI 초안 생성';
  document.getElementById('aiProgress').classList.toggle('hidden',!on);
}

function showAiError(message) {
  const box=document.getElementById('aiError');
  box.textContent=message;
  box.classList.remove('hidden');
}

function hideAiError() {
  document.getElementById('aiError').classList.add('hidden');
}

async function generateAiDraft() {
  hideAiError();

  const category=document.getElementById('writerCategory').value.trim();
  const title=document.getElementById('writerTitle').value.trim();
  const point=document.getElementById('writerPoint').value.trim();

  if(!title) {
    showAiError('제목이 비어 있어요. 제목을 먼저 입력해 주세요.');
    return;
  }

  setAiLoading(true);

  try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          title,
          point,
          source_url: window.currentSourceUrl || '',
          source_name: window.currentSourceName || '',
          parent_title: currentDraftId
            ? drafts.find(item => item.id === currentDraftId)?.parentTitle || ''
            : '',
          parent_draft_id: currentDraftId
            ? drafts.find(item => item.id === currentDraftId)?.parentDraftId || ''
            : ''
        })
      });

    const data=await response.json().catch(()=>({}));

    if(!response.ok) {
      throw new Error(data.error||`AI 요청 실패 (${response.status})`);
    }

    if(!data.html) throw new Error('AI 응답에 HTML이 없어요.');


document.getElementById('writerHtml').value = data.html;

// 영문 퍼머링크 자동 입력
const permalinkInput =
  document.getElementById('writerPermalink');

const generatedPermalink =
  String(data.permalink || '').trim().toLowerCase();

if (
  permalinkInput &&
  !permalinkInput.value.trim() &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(generatedPermalink)
) {
  permalinkInput.value = generatedPermalink;
}

showToast('AI 초안이 완성됐어요 ✨');

  } catch(error) {
    console.error(error);
    showAiError(error.message||'AI 초안 생성 중 오류가 발생했어요.');
  } finally {
    setAiLoading(false);
  }
}


function setTopicLoading(on) {
  const btn = document.getElementById('runTopicSearchBtn');
  btn.disabled = on;
  btn.textContent = on ? '찾는 중...' : '오늘 글감 찾기';
  document.getElementById('topicProgress').classList.toggle('hidden', !on);
}

function showTopicError(message) {
  const box = document.getElementById('topicError');
  box.textContent = message;
  box.classList.remove('hidden');
}

function hideTopicError() {
  document.getElementById('topicError').classList.add('hidden');
}

/* 기존 초안 및 발행글 중복 확인 */
function findExistingTopic(title) {
  const normalize = text =>
    String(text || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');

  const target = normalize(title);

  if (!target) return null;

  return drafts.find(item =>
    normalize(item.title) === target
  ) || null;
}

/* 유사 제목 중복 감지 */
function findSimilarTopic(title) {
  const getWords = text =>
    String(text || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(word =>
        word.length >= 2 &&
        !/^\d+(년|월|일)?$/.test(word) &&
        !['방법', '정리', '총정리', '알아보기', '및', '가이드'].includes(word)
      );

  const targetWords = new Set(getWords(title));

  if (targetWords.size < 2) return null;

  let bestMatch = null;
  let bestScore = 0;

  drafts.forEach(item => {
    const existingWords = new Set(getWords(item.title));

    const commonWords = [...targetWords].filter(
      word => existingWords.has(word)
    );

    const score =
      (2 * commonWords.length) /
      (targetWords.size + existingWords.size);

    if (
      commonWords.length >= 2 &&
      score >= 0.6 &&
      score > bestScore
    ) {
      bestScore = score;
      bestMatch = {
        ...item,
        similarity: Math.round(score * 100)
      };
    }
  });

  return bestMatch;
}


function cleanTopicText(value) {
  return String(value || '')
    .replace(/\(\s*\[[^\]]*\]\(https?:\/\/[^\s)]+\)\s*\)/gi, '')
    .replace(/\[[^\]]*\]\(https?:\/\/[^\s)]+\)/gi, '')
    .replace(/\(\s*https?:\/\/[^\s)]+\s*\)/gi, '')
    .replace(/https?:\/\/[^\s<>"')]+/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}


function renderLiveTopics() {
  renderDashboardStats();
    
  const list = document.getElementById('liveTopics');
  const empty = document.getElementById('topicEmpty');
  const homeList = document.getElementById('topIdeas');

  if (!Array.isArray(liveTopics) || !liveTopics.length) {
  list.innerHTML = '';
  empty.classList.remove('hidden');

  if (homeList) {
    homeList.innerHTML = `
      <div class="empty-card">
        🔥 최신 글감 찾기를 눌러 새로운 글감을 찾아보세요.
      </div>
    `;
  }

  return;
}

  empty.classList.add('hidden');

  list.innerHTML = liveTopics.map((t, index) => {
    const grade = String(t.grade || 'B').toUpperCase();
    
    const existing = findExistingTopic(t.title);

    const similar = existing
      ? null
      : findSimilarTopic(t.title);

    const sourceLink = t.source_url
      ? `<a class="source-link" href="${escapeHtml(t.source_url)}" target="_blank" rel="noopener noreferrer">출처 확인 ↗</a>`
      : '';

    const verification =
      t.verification_status === 'verified'
        ? `<div class="verification-badge verified">
             ✓ 공식 출처 확인됨
             <small>${escapeHtml(t.verification_note || '')}</small>
           </div>`
        : t.verification_status === 'current_check'
        ? `<div class="verification-badge current-check">
             ⚠ 현재 상태 확인 필요
             <small>${escapeHtml(t.verification_note || '')}</small>
           </div>`
        : '';

    return `
      <article class="topic-card">
        <div class="topic-card-head">
          <div class="tag-row">
            <span class="grade-badge grade-${escapeHtml(grade)}">${escapeHtml(grade)}급</span>
            <span class="tag">${escapeHtml(t.category || '생활정보')}</span>
            ${t.freshness ? `<span class="tag">${escapeHtml(t.freshness)}</span>` : ''}
          </div>

          <div class="topic-score">${escapeHtml(t.score || '-')}</div>
        </div>

        <h4>${escapeHtml(t.title || '제목 없음')}</h4>
          
          <p class="topic-reason">
            ${escapeHtml(cleanTopicText(t.reason))}
          </p>


        <div class="topic-source">
          ${t.source_name ? `출처: ${escapeHtml(t.source_name)} ` : ''}
          ${sourceLink}
        </div>

        ${verification}
        ${
          similar
            ? `
              <div class="similar-topic-notice">
                <strong>⚠ 비슷한 주제의 글이 있어요.</strong>

                <small>제목 유사도 ${similar.similarity}%</small>

                <p>${escapeHtml(similar.title)}</p>

                <div class="tag-row">
                  <span class="tag">
                    ${escapeHtml(similar.status || '초안')}
                  </span>
                </div>

                ${
                  similar.status === '발행완료' && similar.publishedUrl
                    ? `
                      <a
                        class="small-btn"
                        href="${escapeHtml(similar.publishedUrl)}"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        기존 발행 글 보기 ↗
                      </a>
                    `
                    : `
                      <button
                        class="small-btn"
                        onclick="continueDraft('${similar.id}')"
                      >
                        기존 글 확인하기
                      </button>
                    `
                }
              </div>
            `
            : ''
        }

        <div class="topic-actions">
          ${
            existing
              ? existing.status === '발행완료'
                ? `
                  <span class="tag">✓ 발행 완료</span>

                  ${
                    existing.publishedUrl
                      ? `
                        <a
                          class="small-btn"
                          href="${escapeHtml(existing.publishedUrl)}"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          기존 발행 글 보기 ↗
                        </a>
                      `
                      : ''
                  }
                `
                : `
                  <span class="tag">✏️ 작성 중</span>

                  <button
                    class="small-btn primary"
                    onclick="continueDraft('${existing.id}')"
                  >
                    이어서 작성하기
                  </button>
                `
              : `
                <button
                  class="small-btn primary"
                  onclick="writeLiveTopic(${index})"
                >
                  이 주제로 초안 만들기
                </button>
              `
          }
                </div>
      </article>
    `;
  }).join('');

  // 홈 화면에도 최신 글감 표시
  if (homeList) {
    homeList.innerHTML = list.innerHTML;
  }
}


window.writeLiveTopic = function(index) {
  const t = liveTopics[index];
  if (!t) return;

  rememberWriterOrigin();
  resetCleanHtml();
  
  document.getElementById('writerPermalink').value = '';
  document.getElementById('writerPermalink').readOnly = false;

  currentDraftId = null;


  window.currentSourceUrl = t.source_url || '';
  window.currentSourceName = t.source_name || '';

  lastFactCheckResult = null;
  lastFactCheckProblems = [];
  lastVerifyWasRecheck = false;

document
  .getElementById('factCheckBox')
  ?.classList.add('hidden');

document
  .getElementById('factFixActions')
  ?.classList.add('hidden');

document
  .getElementById('publishCheckBox')
  ?.classList.add('hidden');
  
  document.getElementById('writerCategory').value = t.category || '';
  document.getElementById('writerTitle').value = t.title || '';
  document.getElementById('writerPoint').value = [
    t.reason || '',
    t.key_points || '',
    t.source_name ? `참고 출처: ${t.source_name}` : '',
  ].filter(Boolean).join('\n');
  document.getElementById('writerHtml').value = '';

  hideAiError();
  showView('writer');

  renderRelatedPublishedDrafts();
  renderNextPostIdeas();
};


async function findLiveTopics() {
  hideTopicError();
  setTopicLoading(true);

  const count = Number(document.getElementById('topicCount').value) || 3;

  try {
    const mode = document.getElementById('topicMode')?.value || 'all';

    const existingTitles = [...new Set(
      [
        ...drafts.map(item => item.title),
        ...liveTopics.map(item => item.title)
      ]
        .filter(title => typeof title === 'string' && title.trim())
        .map(title => title.trim())
    )].slice(0, 100);

    const response = await fetch('/api/topics', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({
        count,
        mode,
        existingTitles
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) throw new Error(data.error || `글감 검색 실패 (${response.status})`);
    if (!Array.isArray(data.topics)) throw new Error('글감 응답 형식이 올바르지 않아요.');

    liveTopics = data.topics;
    localStorage.setItem('blogos_live_topics', JSON.stringify(liveTopics));
    renderLiveTopics();
    showToast(`최신 글감 ${liveTopics.length}개를 찾았어요 🔥`);
  } catch (error) {
    console.error(error);
    showTopicError(error.message || '최신 글감 검색 중 오류가 발생했어요.');
  } finally {
    setTopicLoading(false);
  }
}

async function loadIdeas() {
  const btn = document.getElementById('loadSheetBtn');

  if (btn.disabled) return;

  btn.disabled = true;
  btn.textContent = '불러오는 중...';

  document.getElementById('homeLoading').classList.add('hidden');
  document.getElementById('ideasLoading').classList.remove('hidden');

  document.getElementById('systemStatusText').textContent =
    'Google Sheets에 연결하고 있어요';

  try {
    const response = await fetch(API_URL, {
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error('올바른 글감 데이터가 아닙니다.');
    }

    ideas = data
      .filter(row => Object.values(row).some(v => String(v ?? '').trim()))
      .map(normalizeIdea);
    
    /* 기획 글감 자동 저장 */
    localStorage.setItem('blogos_planned_ideas', JSON.stringify(ideas));
    
    renderIdeas();

    document.getElementById('statusDot').className =
      'status-dot good';

    document.getElementById('systemStatusText').textContent =
      '기획 글감을 정상적으로 불러왔어요';

  } catch (error) {
    console.error(error);

    renderIdeas();

    document.getElementById('statusDot').className =
      'status-dot bad';

    document.getElementById('systemStatusText').textContent =
      '시트 연결 실패 · 기존 글감 유지';

    alert('구글 시트에 연결하지 못했어요.\n잠시 후 다시 시도해 주세요.');

  } finally {
    document.getElementById('homeLoading').classList.add('hidden');
    document.getElementById('ideasLoading').classList.add('hidden');

    btn.disabled = false;
    btn.textContent = '↻ 시트 불러오기';
  }
}

document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
document.getElementById('findTopicsBtn').addEventListener('click',()=>showView('finder'));
document.getElementById('runTopicSearchBtn').addEventListener('click',findLiveTopics);
document.getElementById('refreshBtn').addEventListener('click',loadIdeas);
document.getElementById('generateAiBtn').addEventListener('click',generateAiDraft);
document.getElementById('saveDraftBtn').addEventListener('click',saveDraft);
document.getElementById('previewBtn').addEventListener('click',()=>{renderPreview();showView('preview');});

document.getElementById('themeBtn').addEventListener('click',()=>{
  document.body.classList.toggle('light');
  localStorage.setItem('blogos_theme',document.body.classList.contains('light')?'light':'dark');
});

if(localStorage.getItem('blogos_theme')==='light') document.body.classList.add('light');

renderDraft();
renderLiveTopics();

/* 기획 글감 초기 화면 설정 */
document.getElementById('homeLoading').classList.add('hidden');
document.getElementById('ideasLoading').classList.add('hidden');

document.getElementById('systemStatusText').textContent =
  '기획 글감은 필요할 때 불러오세요';

renderIdeas();

document.getElementById('copyTitleBtn')?.addEventListener('click', async () => {
  const title = document.getElementById('writerTitle')?.value || '';

  if (!title.trim()) {
    alert('복사할 제목이 없어요.');
    return;
  }

  await navigator.clipboard.writeText(title);

  const btn = document.getElementById('copyTitleBtn');
  const original = btn.textContent;

  btn.textContent = '✓ 제목 복사됨';

  setTimeout(() => {
    btn.textContent = original;
  }, 1500);
});


/* 본문 정리 기능 */

let pendingCleanHtml = null;
let originalCleanHtml = null;

function resetCleanHtml() {
  pendingCleanHtml = null;
  originalCleanHtml = null;

  document.getElementById('cleanHtmlBox')
    ?.classList.add('hidden');

  document.getElementById('undoCleanHtmlBtn')
    ?.classList.add('hidden');
}

document.getElementById('cleanHtmlBtn')
  ?.addEventListener('click', () => {

    const editor = document.getElementById('writerHtml');
    const original = editor.value;

    if (!original.trim()) {
      alert('정리할 글이 없어요.');
      return;
    }

    const changes = [];

    const cleaned = original.replace(
      /<!--[\s\S]*?-->|<[^>]*>|[^<]+/g,
      part => {
        if (part.startsWith('<')) return part;

        return part.replace(
          /\(\s*\[[^\]]+\]\s*\(https?:\/\/[^\s)]+\)\s*\)|\[[^\]]+\]\s*\(https?:\/\/[^\s)]+\)|\([^()\s]+\.[a-z]{2,}\)\s*\(https?:\/\/[^\s)]+\)/gi,
          match => {
            changes.push(match);
            return '';
          }
        );
      }
    );

    if (!changes.length) {
      alert('자동 정리할 출처 문자열이 없어요.');
      return;
    }

    pendingCleanHtml = {
      original,
      cleaned,
      draftId: currentDraftId
    };

    document.getElementById('cleanHtmlSummary')
      .textContent =
        `출처 문자열 ${changes.length}개를 발견했어요. 삭제할 내용을 확인해 주세요.`;

    const changesBox =
      document.getElementById('cleanHtmlChanges');

    changesBox.replaceChildren();

    changes.forEach((item, index) => {
      const p = document.createElement('p');

      p.textContent = `${index + 1}. ${item}`;
      p.style.overflowWrap = 'anywhere';

      changesBox.appendChild(p);
    });

    document.getElementById('cleanHtmlBox')
      .classList.remove('hidden');

    document.getElementById('cleanHtmlBox')
      .scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
  });


/* 정리 취소 */

document.getElementById('cancelCleanHtmlBtn')
  ?.addEventListener('click', () => {

    pendingCleanHtml = null;

    document.getElementById('cleanHtmlBox')
      .classList.add('hidden');
  });


/* 정리 적용 */

document.getElementById('applyCleanHtmlBtn')
  ?.addEventListener('click', () => {

    if (!pendingCleanHtml) return;

    const editor = document.getElementById('writerHtml');

    if (
      editor.value !== pendingCleanHtml.original ||
      currentDraftId !== pendingCleanHtml.draftId
    ) {
      alert('글이 변경되었어요. 본문 정리를 다시 실행해 주세요.');
      resetCleanHtml();
      return;
    }

    originalCleanHtml = {
      original: pendingCleanHtml.original,
      cleaned: pendingCleanHtml.cleaned,
      draftId: currentDraftId
    };

    editor.value = pendingCleanHtml.cleaned;

    pendingCleanHtml = null;

    document.getElementById('cleanHtmlBox')
      .classList.add('hidden');

    document.getElementById('undoCleanHtmlBtn')
      .classList.remove('hidden');

    document.getElementById('publishCheckBox')
      ?.classList.add('hidden');

    alert('본문 정리가 완료됐어요. 확인 후 저장해 주세요.');
  });


/* 정리 전 원본 복원 */

document.getElementById('undoCleanHtmlBtn')
  ?.addEventListener('click', () => {

    if (!originalCleanHtml) return;

    const editor = document.getElementById('writerHtml');

    if (
      editor.value !== originalCleanHtml.cleaned ||
      currentDraftId !== originalCleanHtml.draftId
    ) {
      alert('정리 이후 글이 변경되어 자동 복원할 수 없어요.');
      return;
    }

    if (!confirm('본문 정리 전 상태로 복원할까요?')) {
      return;
    }

    editor.value = originalCleanHtml.original;

    document.getElementById('publishCheckBox')
      ?.classList.add('hidden');

    resetCleanHtml();

    alert('정리 전 원본으로 복원했어요.');
  });



/* 퍼머링크 복사 */

document.getElementById('copyPermalinkBtn')
  ?.addEventListener('click', async () => {

    const input = document.getElementById('writerPermalink');
    const permalink = input.value.trim();

    if (!permalink) {
      alert('복사할 퍼머링크가 없어요.');
      return;
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(permalink)) {
      alert('영문 소문자, 숫자, 하이픈(-)만 사용해 주세요.');
      input.focus();
      return;
    }

    try {
      await navigator.clipboard.writeText(permalink);

      showToast('퍼머링크가 복사됐어요 🔗');

    } catch (error) {
      console.error(error);

      input.focus();
      input.select();

      alert('자동 복사에 실패했어요. 선택된 주소를 직접 복사해 주세요.');
    }
  });


document.getElementById('copyHtmlBtn')?.addEventListener('click', async () => {
  const originalHtml = document.getElementById('writerHtml')?.value || '';

  if (!originalHtml.trim()) {
    alert('복사할 글이 없어요.');
    return;
  }

  const temp = document.createElement('template');
  temp.innerHTML = originalHtml;

  // 미발행 추천 글 영역 제거
  temp.content.querySelectorAll('.series-next')
    .forEach(el => el.remove());

  // 실제 주소가 없는 연결글 제거
  temp.content.querySelectorAll('a[href^="INTERNAL_LINK_"]')
    .forEach(link => {
      const block = link.closest('.related-button');

      if (block) {
        block.remove();
      } else {
        link.remove();
      }
    });

  const safeHtml = temp.innerHTML.trim();


  await navigator.clipboard.writeText(safeHtml);

  const btn = document.getElementById('copyHtmlBtn');
  const original = btn.textContent;

  btn.textContent = '✓ 발행용 HTML 복사됨';

  setTimeout(() => {
    btn.textContent = original;
  }, 1500);
});

function stripHtml(html) {
  const temp = document.createElement('div');
  temp.innerHTML = html;
  return temp.textContent || temp.innerText || '';
}

function runPublishCheck() {
  const title =
    document.getElementById('writerTitle')?.value.trim() || '';

  const html =
    document.getElementById('writerHtml')?.value || '';

  if (!html.trim()) {
    alert('먼저 AI 초안을 만들어 주세요.');
    return;
  }

  const text = stripHtml(html).replace(/\s+/g, ' ').trim();

  const checks = [];


function addCheck(label, passed, points, note = '', earnedPoints = null) {
  checks.push({
    label,
    passed,
    points: earnedPoints === null
      ? (passed ? points : 0)
      : Math.max(0, Math.min(points, earnedPoints)),
    max: points,
    note
  });
}



  /* 1. 제목 */
  const titleGood =
    title.length >= 15 &&
    title.length <= 60;

  addCheck(
    '제목 길이',
    titleGood,
    10,
    titleGood
      ? '검색 결과에서 읽기 좋은 길이예요.'
      : '제목은 약 15~60자 정도가 좋아요.'
  );


  /* 2. 공식 출처 */
  const hasOfficialSource =
    html.includes('official-source') ||
    Boolean(window.currentSourceUrl);

  addCheck(
    '공식 출처',
    hasOfficialSource,
    15,
    hasOfficialSource
      ? '공식 출처가 연결되어 있어요.'
      : '공식 출처를 한 번 더 확인해 주세요.'
  );


  /* 3. 공식 행동 버튼 */
  const hasOfficialAction =
    html.includes('official-action');

  addCheck(
    '신청·예약·조회 버튼',
    hasOfficialAction || !window.currentSourceUrl,
    10,
    hasOfficialAction
      ? '공식 행동 버튼이 있어요.'
      : window.currentSourceUrl
      ? '공식 URL은 있지만 행동 버튼이 없어요.'
      : '이 글은 행동 버튼이 꼭 필요한 주제는 아닐 수 있어요.'
  );


  /* 4. 핵심 요약 */
  const hasSummary =
    html.includes('summary-box');

  addCheck(
    '핵심 요약',
    hasSummary,
    10,
    hasSummary
      ? '핵심 내용이 앞부분에 정리되어 있어요.'
      : '짧은 핵심 요약 박스가 있으면 읽기 쉬워져요.'
  );


  /* 5. 소제목 */
  const h2Count =
    (html.match(/<h2\b/gi) || []).length;

  addCheck(
    '소제목 구조',
    h2Count >= 2,
    10,
    h2Count >= 2
      ? `h2 소제목이 ${h2Count}개 있어요.`
      : 'h2 소제목을 2개 이상 사용해 주세요.'
  );



/* 6. 글 길이 */
const textLength = text.length;

const lengthGood = textLength >= 800;

const lengthPoints =
  textLength < 500 ? 0 :
  textLength < 800 ? 5 : 10;

let lengthMessage = '';

if (textLength < 500) {
  lengthMessage = '핵심 설명을 조금 더 보완해 보세요.';
} else if (textLength < 800) {
  lengthMessage = '필요한 정보가 충분한지 확인해 보세요.';
} else if (textLength <= 3000) {
  lengthMessage = '읽기 좋은 적정 분량이에요.';
} else if (textLength <= 5000) {
  lengthMessage = '충분한 정보를 제공하는 글이에요.';
} else {
  lengthMessage = '중복 내용과 가독성을 확인해 보세요.';
}

addCheck(
  '글 길이',
  lengthGood,
  10,
  `약 ${textLength}자예요. ${lengthMessage}`,
  lengthPoints
);


  /* 7. FAQ */
  const hasFaq =
    /FAQ|자주 묻는 질문/i.test(html);

  addCheck(
    'FAQ',
    hasFaq,
    10,
    hasFaq
      ? '짧은 FAQ가 포함되어 있어요.'
      : 'FAQ 2~3개를 넣으면 검색 질문을 더 잘 받을 수 있어요.'
  );


  /* 8. 애드센스 자리 */
  const adCount =
    [
      'ADSENSE_TOP',
      'ADSENSE_MIDDLE',
      'ADSENSE_BOTTOM'
    ].filter(name => html.includes(name)).length;

  addCheck(
    '애드센스 자리',
    adCount >= 2,
    10,
    adCount >= 2
      ? `광고 자리표시자 ${adCount}개가 있어요.`
      : '광고 위치가 충분히 표시되어 있는지 확인해 주세요.'
  );


  /* 9. 미연결 내부링크 */
  const internalLinks =
    (html.match(/INTERNAL_LINK_/g) || []).length;

  addCheck(
    '내부 연결글',
    internalLinks === 0,
    5,
    internalLinks === 0
      ? '미연결 링크가 없어요.'
      : `연결 전 관련글 ${internalLinks}개가 있어요. HTML 복사할 때 자동 제거됩니다.`
  );


  /* 10. 긴 URL 노출 */
  const visibleUrl =
    /https?:\/\/[^\s<]{20,}/i.test(text);

  addCheck(
    '본문 URL 노출',
    !visibleUrl,
    10,
    !visibleUrl
      ? '긴 URL이 본문에 그대로 노출되지 않아요.'
      : '본문에 긴 URL 문자열이 보여요. 버튼으로 바꾸는 게 좋아요.'
  );


  const score =
    checks.reduce(
      (sum, item) => sum + item.points,
      0
    );

  const scoreEl =
    document.getElementById('publishScore');

  const statusEl =
    document.getElementById('publishStatus');

  const listEl =
    document.getElementById('publishChecks');

  const box =
    document.getElementById('publishCheckBox');


  scoreEl.textContent = `${score}점`;

  let status = '';

  if (score >= 90) {
    status = '발행 준비 완료 ✓';
  } else if (score >= 75) {
    status = '거의 준비됐어요';
  } else if (score >= 60) {
    status = '조금 더 확인해요';
  } else {
    status = '수정이 필요해요';
  }

  statusEl.textContent = status;


  listEl.innerHTML = checks.map(item => `
    <div class="publish-check-item ${item.passed ? 'passed' : 'warning'}">

      <div class="publish-check-icon">
        ${item.passed ? '✓' : '!'}
      </div>

      <div class="publish-check-text">
        <strong>${item.label}</strong>
        <small>${item.note}</small>
      </div>

      <span class="publish-check-point">
        ${item.points}/${item.max}
      </span>

    </div>
  `).join('');


  box.classList.remove('hidden');

  showToast(`발행 준비도 ${score}점`);
}


document
  .getElementById('checkPublishBtn')
  ?.addEventListener(
    'click',
    runPublishCheck
  );

function setFactCheckLoading(on) {
  const btn = document.getElementById('verifyFactsBtn');
  const loading = document.getElementById('factCheckLoading');

  if (btn) {
    btn.disabled = on;
    btn.textContent = on ? '검증 중...' : '🔍 사실 검증';
  }

  if (loading) {
    loading.classList.toggle('hidden', !on);
  }
}

function showFactCheckError(message) {
  const box = document.getElementById('factCheckError');

  if (!box) return;

  box.textContent = message;
  box.classList.remove('hidden');
}

function hideFactCheckError() {
  document
    .getElementById('factCheckError')
    ?.classList.add('hidden');
}

function renderFactCheck(result) {
    lastFactCheckResult = result;
  
  lastFactCheckProblems = Array.isArray(result.checks)
  ? result.checks.filter(
      item =>
        item.status === 'incorrect' ||
        item.status === 'needs_check'
    )
  : [];
  
  const box = document.getElementById('factCheckBox');
  const statusEl = document.getElementById('factCheckStatus');
  const summaryEl = document.getElementById('factCheckSummary');
  const resultsEl = document.getElementById('factCheckResults');

  if (!box || !statusEl || !summaryEl || !resultsEl) return;

  const checks = Array.isArray(result.checks)
    ? result.checks
    : [];

  const problems = checks.filter(
    item =>
      item.status === 'needs_check' ||
      item.status === 'incorrect'
  );

  const verified = checks.filter(
    item => item.status === 'verified'
  );

  /* 전체 판정 */
const incorrectCount = Number(result.incorrect_count || 0);
const needsCheckCount = Number(result.needs_check_count || 0);

if (incorrectCount > 0) {
  statusEl.textContent = '! 수정 후 발행';

} else if (needsCheckCount > 0) {
  statusEl.textContent = '⚠ 확인 후 발행';

} else if (lastVerifyWasRecheck) {
  statusEl.textContent = '✓ 수정 확인 완료';

} else {
  statusEl.textContent = '✓ 발행 가능';
}

  if (
  incorrectCount === 0 &&
  needsCheckCount === 0
) {
  updateCurrentDraftStatus('발행대기');
}

/* 문제가 있을 때만 수정 버튼 표시 */

/* 최초 검증에서만 AI 수정 버튼 표시 */

const fixActions =
  document.getElementById('factFixActions');

const hasProblem =
  problems.length > 0 ||
  incorrectCount > 0 ||
  needsCheckCount > 0;

const needsManualReview =
  lastVerifyWasRecheck && hasProblem;

if (fixActions) {
  fixActions.classList.toggle(
    'hidden',
    !hasProblem || needsManualReview
  );
}

if (needsManualReview) {
  statusEl.textContent = '⚠ 직접 확인 필요';
}
  summaryEl.textContent =
    `확인 ${result.verified_count || 0} · ` +
    `확인 필요 ${result.needs_check_count || 0} · ` +
    `오류 ${result.incorrect_count || 0}`;

  let html = '';

  /* 문제가 있을 때만 먼저 표시 */
  if (problems.length) {
    html += `
      <div class="fact-problem-box">
        <strong>먼저 확인할 것</strong>
    `;

    problems.forEach(item => {
      const isWrong = item.status === 'incorrect';

      html += `
        <div class="fact-problem-item">
          <span>${isWrong ? '❌' : '⚠️'}</span>

          <div>
            <b>${escapeHtml(item.claim || '')}</b>
            <p>${escapeHtml(item.evidence || '')}</p>

            ${
              item.source_url
                ? `<a href="${escapeHtml(item.source_url)}"
                      target="_blank"
                      rel="noopener noreferrer">
                     ${escapeHtml(item.source_name || '공식 출처')} ↗
                   </a>`
                : ''
            }
          </div>
        </div>
      `;
    });

    html += `</div>`;
  } else {
    html += `
      <div class="fact-all-good">
        <strong>🟢 공식 자료와 대조 완료</strong>
        <p>
          핵심 사실 ${verified.length}개를 확인했고
          현재 발견된 오류가 없어요.
        </p>
      </div>
    `;
  }

  /* 정상 결과는 접어두기 */
  if (verified.length) {
    html += `
      <details class="fact-details">
        <summary>
          검증 상세보기 (${verified.length}개) ↓
        </summary>

        <div class="fact-details-list">
    `;

    verified.forEach(item => {
      html += `
        <div class="fact-detail-item">
          <div>
            <strong>✓ ${escapeHtml(item.claim || '')}</strong>
            <p>${escapeHtml(item.evidence || '')}</p>
          </div>

          ${
            item.source_url
              ? `<a href="${escapeHtml(item.source_url)}"
                    target="_blank"
                    rel="noopener noreferrer">
                   ${escapeHtml(item.source_name || '공식 출처')} ↗
                 </a>`
              : ''
          }
        </div>
      `;
    });

    html += `
        </div>
      </details>
    `;
  }

  /* 반복 수정 방지 안내 */

if (needsManualReview) {
  html += `
    <div class="fact-problem-box">
      <strong>🔎 마지막 확인이 필요해요</strong>
      <p>
        AI 수정과 재검증을 진행했지만
        아직 확인이 필요한 내용이 남아 있어요.
      </p>
      <p>
        위 공식 출처를 직접 확인하고
        필요한 부분만 수정해 주세요.
      </p>
      <p>
        불필요한 반복 수정과 API 비용을 줄이기 위해
        이번 검증의 AI 수정은 여기서 종료해요.
      </p>
    </div>
  `;
}
  
  resultsEl.innerHTML = html;

  box.classList.remove('hidden');
}

async function verifyFacts() {
  hideFactCheckError();

  const title =
    document.getElementById('writerTitle')?.value.trim() || '';

  const html =
    document.getElementById('writerHtml')?.value || '';

  if (!title) {
    alert('제목이 없어요.');
    return;
  }

  if (!html.trim()) {
    alert('먼저 AI 초안을 만들어 주세요.');
    return;
  }

  const box = document.getElementById('factCheckBox');
  box?.classList.remove('hidden');

  setFactCheckLoading(true);
updateCurrentDraftStatus('검증중');

  
try {
  const isRecheck =
    Array.isArray(lastFactCheckProblems) &&
    lastFactCheckProblems.length > 0 &&
    !lastFactCheckResult;
  lastVerifyWasRecheck = isRecheck;


const response = await fetch('/api/verify', {
  method: 'POST',

  headers: {
    'Content-Type': 'application/json'
  },

  body: JSON.stringify({
    title,
    point: document.getElementById('writerPoint').value.trim(),
    html,
    source_url: window.currentSourceUrl || '',
    source_name: window.currentSourceName || '',
    mode: isRecheck ? 'recheck' : 'full',
    recheck_items: isRecheck ? lastFactCheckProblems : []
  })
});


  const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error ||
        `사실 검증 실패 (${response.status})`
      );
    }

    renderFactCheck(data);

    showToast('사실 검증이 끝났어요 🔍');

  } catch (error) {
    console.error(error);

    showFactCheckError(
      error.message ||
      '사실 검증 중 오류가 발생했어요.'
    );

  } finally {
    setFactCheckLoading(false);
  }
}

document
  .getElementById('verifyFactsBtn')
  ?.addEventListener(
    'click',
    verifyFacts
  );

async function fixVerifiedFacts() {
  if (!lastFactCheckResult) {
    alert('먼저 사실 검증을 해주세요.');
    return;
  }

  const title =
    document.getElementById('writerTitle')?.value.trim() || '';

  const html =
    document.getElementById('writerHtml')?.value || '';

  const btn = document.getElementById('fixFactsBtn');

  if (!html.trim()) {
    alert('수정할 글이 없어요.');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = '✨ 수정하고 있어요...';
  }

  try {
    const response = await fetch('/api/fix', {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },


        body: JSON.stringify({
          title,
          point: document.getElementById('writerPoint').value.trim(),
          html,
          verification: lastFactCheckResult,

        source_url: window.currentSourceUrl || '',
        source_name: window.currentSourceName || ''
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error ||
        `수정 요청 실패 (${response.status})`
      );
    }


/* 통합 수정 결과 확인 */
if (
  typeof data.title !== 'string' ||
  typeof data.point !== 'string' ||
  typeof data.html !== 'string' ||
  !data.title.trim() ||
  !data.html.trim()
) {
  throw new Error('올바른 수정 결과를 받지 못했어요.');
}

/* 수정된 제목, 핵심 포인트, 본문 반영 */
document.getElementById('writerTitle').value = data.title;
document.getElementById('writerPoint').value = data.point;
document.getElementById('writerHtml').value = data.html;

/* 이전 본문 정리 기록 초기화 */
resetCleanHtml();

/* 기존 발행 준비도 검사 초기화 */
document
  .getElementById('publishCheckBox')
  ?.classList.add('hidden');


    /* 기존 검증 결과는 더 이상 유효하지 않음 */
    lastFactCheckResult = null;

    document
      .getElementById('factCheckBox')
      ?.classList.add('hidden');

    document
      .getElementById('factFixActions')
      ?.classList.add('hidden');

showToast('수정 완료! 자동 재검증을 시작해요 ✨');

if (btn) {
  btn.textContent = '🔍 수정된 내용 재검증 중...';
}

await verifyFacts();

  } catch (error) {
    console.error(error);

    showFactCheckError(
      error.message ||
      '글을 수정하는 중 오류가 발생했어요.'
    );

  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ 검증 결과 반영해서 수정';
    }
  }
}


document
  .getElementById('fixFactsBtn')
  ?.addEventListener(
    'click',
    fixVerifiedFacts
  );

/* 맨 위로 이동 버튼 작동 */
const scrollTopBtn = document.getElementById('scrollTopBtn');

if (scrollTopBtn) {
  function updateScrollTopButton() {
    scrollTopBtn.classList.toggle(
      'hidden',
      window.scrollY < 400
    );
  }

  window.addEventListener(
    'scroll',
    updateScrollTopButton,
    { passive: true }
  );

  scrollTopBtn.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  });

  updateScrollTopButton();
}

/* Blogger 발행글 불러오기 */
async function syncBloggerPosts() {
  const btn = document.getElementById('syncBloggerBtn');
  const status = document.getElementById('bloggerSyncStatus');

  if (!btn || !status) return;

  btn.disabled = true;
  btn.textContent = '불러오는 중...';

  status.textContent =
    'Blogger에서 기존 발행글을 불러오고 있어요.';

  try {
    const response = await fetch('/api/blogger', {
      cache: 'no-store'
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || 'Blogger 연결에 실패했어요.'
      );
    }

    if (!Array.isArray(data.posts)) {
      throw new Error('게시물 목록을 확인할 수 없어요.');
    }

    const merged = [...drafts];

    let added = 0;
    let skipped = 0;

    // 발행 URL 비교용
    const normalizeUrl = value => {
      try {
        const url = new URL(value);

        if (!['http:', 'https:'].includes(url.protocol)) {
          return '';
        }

        return (
          url.hostname.toLowerCase() +
          url.pathname.replace(/\/+$/, '')
        );
      } catch {
        return '';
      }
    };

    for (const post of data.posts) {
      const postUrl = normalizeUrl(post.publishedUrl);

      if (!post.bloggerId || !post.title || !postUrl) {
        skipped++;
        continue;
      }

      const existing = merged.find(item =>
        String(item.bloggerId || '') ===
          String(post.bloggerId) ||
        normalizeUrl(item.publishedUrl) === postUrl
      );

      // 기존 콘텐츠는 덮어쓰지 않음
      if (existing) {
        skipped++;
        continue;
      }

      const permalink =
        new URL(post.publishedUrl).pathname
          .split('/')
          .pop()
          .replace(/\.html$/i, '');

      merged.push({
        id: `blogger_${post.bloggerId}`,
        bloggerId: String(post.bloggerId),

        title: post.title,

        category: Array.isArray(post.labels)
          ? post.labels.join(' · ') || '기타'
          : '기타',

        labels: Array.isArray(post.labels)
          ? post.labels
          : [],

        point: '',
        html: '',
        permalink: permalink,

        status: '발행완료',
        publishedUrl: post.publishedUrl,
        publishedAt: post.publishedAt || '',
        createdAt: post.publishedAt || '',
        updatedAt:
          post.updatedAt ||
          post.publishedAt ||
          new Date().toISOString(),

        importedFrom: 'blogger'
      });

      added++;
    }

    // 저장 성공 후 실제 데이터 반영
    localStorage.setItem(
      'blogos_drafts',
      JSON.stringify(merged)
    );

    drafts = merged;

    renderDraft();

    status.textContent =
      `신규 ${added}개 등록 · ${skipped}개 건너뜀` +
      (data.hasMore ? ' · 추가 조회 필요' : '');

    showToast('Blogger 발행글을 불러왔어요 🎉');

  } catch (error) {
    console.error(error);

    status.textContent =
      error.message || '발행글 불러오기에 실패했어요.';

  } finally {
    btn.disabled = false;
    btn.textContent = '↻ Blogger 발행글 불러오기';
  }
}

document
  .getElementById('syncBloggerBtn')
  ?.addEventListener('click', syncBloggerPosts);

/* Blog OS 데이터 백업 */
function exportBackup() {
  const backupData = {
    app: 'Blog OS',
    version: 1,
    exportedAt: new Date().toISOString(),
    drafts: drafts,
    liveTopics: liveTopics,
    plannedIdeas: ideas
 };

  const json = JSON.stringify(backupData, null, 2);

  const blob = new Blob([json], {
    type: 'application/json;charset=utf-8'
  });

  const url = URL.createObjectURL(blob);

  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');

  const link = document.createElement('a');

  link.href = url;
  link.download = `BlogOS_Backup_${date}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Blog OS 백업 파일 복원 */
async function importBackup(event) {
  const input = event.target;
  const file = input.files[0];

  if (!file) return;

  try {
    const text = await file.text();
    const backup = JSON.parse(text);

    // 백업 파일 기본 검증
    if (
      !backup ||
      backup.app !== 'Blog OS' ||
      backup.version !== 1 ||
      !Array.isArray(backup.drafts) ||
      !Array.isArray(backup.liveTopics)
    ) {
      throw new Error('올바른 Blog OS 백업 파일이 아닙니다.');
    }

    // 이전 백업 파일 호환
    const plannedIdeas =
      backup.plannedIdeas === undefined
        ? []
        : backup.plannedIdeas;

    if (!Array.isArray(plannedIdeas)) {
      throw new Error('기획 글감 데이터 형식이 올바르지 않습니다.');
    }

    // 콘텐츠 및 글감 검증
    const validItem = item =>
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof item.title === 'string' &&
      item.title.trim() !== '';

    if (
      !backup.drafts.every(validItem) ||
      !backup.liveTopics.every(validItem) ||
      !plannedIdeas.every(validItem)
    ) {
      throw new Error('백업 데이터 형식이 올바르지 않습니다.');
    }

    // 제목 비교용 함수
    const normalize = value =>
      String(value || '')
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, '');

    // 현재 콘텐츠 유지
    const mergedDrafts = [...drafts];

    let addedDrafts = 0;
    let skippedDrafts = 0;

    backup.drafts.forEach(item => {
      const exists = mergedDrafts.some(current => {
        if (item.id && current.id) {
          return item.id === current.id;
        }

        return normalize(item.title) ===
          normalize(current.title);
      });

      if (exists) {
        skippedDrafts++;
      } else {
        mergedDrafts.push(item);
        addedDrafts++;
      }
    });

    // 최신 글감 중복 방지
    const mergedTopics = [...liveTopics];

    let addedTopics = 0;

    backup.liveTopics.forEach(item => {
      const exists = mergedTopics.some(current =>
        normalize(current.title) ===
        normalize(item.title)
      );

      if (!exists) {
        mergedTopics.push(item);
        addedTopics++;
      }
    });

    // 기획 글감 중복 방지
    const mergedIdeas = [...ideas];

    let addedIdeas = 0;

    plannedIdeas.forEach(item => {
      const exists = mergedIdeas.some(current =>
        normalize(current.title) ===
        normalize(item.title)
      );

      if (!exists) {
        mergedIdeas.push(item);
        addedIdeas++;
      }
    });

    // 추가할 데이터가 없는 경우
    if (
      addedDrafts === 0 &&
      addedTopics === 0 &&
      addedIdeas === 0
    ) {
      alert(
        '이미 모든 데이터가 저장되어 있어요.\n' +
        '중복 데이터는 추가하지 않았습니다.'
      );
      return;
    }

    // 사용자 확인
    const confirmed = confirm(
      '백업 파일을 복원할까요?\n\n' +
      `추가할 콘텐츠: ${addedDrafts}개\n` +
      `기존 콘텐츠 유지: ${skippedDrafts}개\n` +
      `추가할 AI 글감: ${addedTopics}개\n` +
      `추가할 기획 글감: ${addedIdeas}개\n\n` +
      '현재 저장된 데이터는 삭제하지 않습니다.\n' +
      '직접 생성한 신뢰할 수 있는 백업만 복원하세요.'
    );

    if (!confirmed) return;

    // 복원 전 기존 데이터 보관
    const oldDrafts = localStorage.getItem(
      'blogos_drafts'
    );

    const oldTopics = localStorage.getItem(
      'blogos_live_topics'
    );

    const oldIdeas = localStorage.getItem(
      'blogos_planned_ideas'
    );

    // 복원 전 백업 파일 다운로드
    exportBackup();

    // 데이터 저장
    try {
      localStorage.setItem(
        'blogos_drafts',
        JSON.stringify(mergedDrafts)
      );

      localStorage.setItem(
        'blogos_live_topics',
        JSON.stringify(mergedTopics)
      );

      localStorage.setItem(
        'blogos_planned_ideas',
        JSON.stringify(mergedIdeas)
      );

    } catch (storageError) {
      // 저장 실패 시 기존 데이터 복구
      if (oldDrafts === null) {
        localStorage.removeItem('blogos_drafts');
      } else {
        localStorage.setItem(
          'blogos_drafts',
          oldDrafts
        );
      }

      if (oldTopics === null) {
        localStorage.removeItem('blogos_live_topics');
      } else {
        localStorage.setItem(
          'blogos_live_topics',
          oldTopics
        );
      }

      if (oldIdeas === null) {
        localStorage.removeItem('blogos_planned_ideas');
      } else {
        localStorage.setItem(
          'blogos_planned_ideas',
          oldIdeas
        );
      }

      throw storageError;
    }

    // 저장된 데이터로 화면 다시 불러오기
    alert(
      '백업 복원이 완료되었어요!\n\n' +
      `콘텐츠 ${addedDrafts}개 추가\n` +
      `AI 글감 ${addedTopics}개 추가\n` +
      `기획 글감 ${addedIdeas}개 추가`
    );

    window.location.reload();

  } catch (error) {
    console.error('백업 복원 오류:', error);

    alert(
      '백업 복원에 실패했어요.\n' +
      error.message
    );

  } finally {
    input.value = '';
  }
}

/* 기획 글감 수동 불러오기 */
document.getElementById('loadSheetBtn')
  .addEventListener('click', loadIdeas);
