create extension if not exists pgcrypto;

create table if not exists public.access_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  label text,
  is_active boolean not null default true,
  expires_at timestamptz,
  claimed_user_id uuid references auth.users(id),
  claimed_name text,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.access_codes enable row level security;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  code text not null, course_code text,
  title text not null, description text, emoji text not null default '📘',
  source_sha256 char(64), content_json jsonb not null, content jsonb,
  is_public boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.courses add column if not exists code text;
alter table public.courses add column if not exists description text;
alter table public.courses add column if not exists emoji text not null default '📘';
alter table public.courses add column if not exists source_sha256 char(64);
alter table public.courses add column if not exists content_json jsonb;
alter table public.courses add column if not exists is_public boolean not null default false;
alter table public.courses add column if not exists course_code text;
alter table public.courses add column if not exists content jsonb;
alter table public.courses alter column owner_id drop not null;
create unique index if not exists courses_owner_source_sha256_uidx on public.courses(owner_id,source_sha256) where source_sha256 is not null;
create index if not exists courses_owner_created_idx on public.courses(owner_id,created_at desc);
-- Keep the public HRM course key and uploaded-course keys globally conflict-safe.
with duplicate_codes as (
  select id, code, row_number() over (partition by code order by created_at, id) as duplicate_number
  from public.courses where code is not null
)
update public.courses as course
set code = course.code || '-' || left(replace(course.id::text, '-', ''), 8)
from duplicate_codes as duplicate
where course.id = duplicate.id and duplicate.duplicate_number > 1;
create unique index if not exists courses_code_key on public.courses(code);

-- Seed the public HRM1118E course under a deterministic UUID so all users share one FK target.
insert into public.courses (id, owner_id, code, course_code, title, description, emoji, content_json, content, is_public)
values ('11181118-1118-4118-8118-111811181118'::uuid, null, 'HRM1118E', 'HRM1118E', 'Job Analysis', 'Flagship HRM1118E Job Analysis course.', '📋',
       $hrm_seed${
  "id": "hrm1118e-job-analysis",
  "courseCode": "HRM1118E",
  "title": "Job Analysis",
  "parts": [
    {
      "id": 1,
      "shortTitle": "Part 1: Nature & Role",
      "title": "Part 1 — Nature & Strategic Role of Job Analysis",
      "theme": "theme-ribbon",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Start here! Job Analysis investigates the role itself—never the personal traits of the individual currently sitting in it.",
          "title": "What is Job Analysis?",
          "html": "<p><mark class=\"kw kw-yellow\">Job Analysis (JA)</mark> is a systematic investigative process for collecting, analyzing, and organizing information about a job’s <mark class=\"kw kw-yellow\">Tasks &amp; Duties</mark>, <mark class=\"kw kw-yellow\">Required Competencies (KSAOs)</mark>, Performance Criteria, and Work Context.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Exams frequently test the 6 Core Data Categories collected during Job Analysis. Group them into these 4 pairs!",
          "title": "The 6 Core Data Categories of Job Analysis",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">1 &amp; 2 • BEHAVIORS</span>    <h4>Job- &amp; Worker-Oriented Behaviors</h4>    <p>Captures <mark class=\"kw kw-yellow\">1. Job-oriented behaviors</mark> (tasks &amp; procedures) and <mark class=\"kw kw-yellow\">2. Worker-oriented behaviors</mark> (decision-making &amp; supervision).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">3 • TOOLS &amp; MATERIALS</span>    <h4>Machines, Materials &amp; Equipment</h4>    <p>Documents <mark class=\"kw kw-lime\">3. Interactions with machines, materials &amp; tools</mark>—identifying software, machinery, and gear operated.</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">4 • EVALUATION</span>    <h4>Performance Evaluation Methods</h4>    <p>Establishes 4. Performance evaluation methods including productivity quotas, quality standards, and error thresholds.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">5 &amp; 6 • CONTEXT &amp; KSAO</span>    <h4>Job Context &amp; Personnel Requirements</h4>    <p>Records 5. Job context (working conditions &amp; pay) and 6. Personnel requirements (skills, abilities &amp; traits).</p>  </div></div>"
        },
        {
          "badge": "COMPARISON MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Remember the golden pair of JA outputs: Job Description covers the role; Job Specification covers the human.",
          "title": "Job Description (JD) vs. Job Specification (JS)",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Dimension</th><th>Job Description (JD)</th><th>Job Specification (JS)</th></tr></thead>  <tbody>    <tr><td><strong>Core Focus</strong></td><td><mark class=\"kw kw-cyan\">What the job entails</mark> (tasks, duties, reporting lines)</td><td><mark class=\"kw kw-yellow\">What the person needs</mark> (minimum KSAOs)</td></tr>    <tr><td><strong>Orientation</strong></td><td>Work- &amp; task-oriented</td><td>Worker- &amp; attribute-oriented</td></tr>    <tr><td><strong>Primary HR Use</strong></td><td>Workforce planning, KPIs &amp; job grading</td><td>Resume screening, testing &amp; selection</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "STRATEGIC IMPACT",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Job Analysis is the single source of truth feeding every downstream HR function!",
          "title": "Strategic HR Functions Powered by Job Analysis",
          "html": "<p>Accurate JA directly drives <mark class=\"kw kw-lime\">Recruitment &amp; Selection</mark> (valid interview rubrics), <mark class=\"kw kw-yellow\">Training &amp; Development</mark> (closing skill gaps), <mark class=\"kw kw-cyan\">Performance Appraisal</mark> (objective KPIs), Compensation &amp; Job Evaluation (internal pay equity), and Legal Compliance (job-related hiring standards).</p>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-pink",
          "bgClass": "card-bg-pink",
          "tip": "Tap the 3D flashcard below to flip it and test your recall before advancing to Part 2!",
          "title": "Active Recall — Part 1 Check",
          "flashcard": {
            "q": "What is the key difference between a Job Description (JD) and a Job Specification (JS)?",
            "a": "A Job Description (JD) defines the role's tasks, duties, responsibilities, and working conditions, whereas a Job Specification (JS) defines the minimum human KSAOs (Knowledge, Skills, Abilities, Other Characteristics) required to perform that role."
          }
        }
      ]
    },
    {
      "id": 2,
      "shortTitle": "Part 2: WA & KSAO",
      "title": "Part 2 — Work Activities (WA) & the KSAO / Big Five Framework",
      "theme": "theme-cyan",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Every single Work Activity statement must include all 4 structural parts!",
          "title": "Work Activity (WA) & Its 4 Structural Parts",
          "html": "<p>A <mark class=\"kw kw-yellow\">Work Activity (WA)</mark> is the smallest unit into which work can be divided without analyzing separate physical motions or mental processes. Every well-written WA statement contains: <mark class=\"kw kw-lime\">Action Verb</mark>, <mark class=\"kw kw-yellow\">Tools/Equipment</mark>, Outcome, and Level of Discretion.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "KSAO translates observable work tasks into measurable human attributes.",
          "title": "The KSAO Competency Model",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">K • KNOWLEDGE</span>    <h4>Organized Factual &amp; Procedural Info</h4>    <p><mark class=\"kw kw-yellow\">Knowledge</mark> is inferred cognitive mastery of rules, concepts, and procedures (e.g., labor law, accounting standards).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">S • SKILLS</span>    <h4>Learned Task Proficiency</h4>    <p><mark class=\"kw kw-lime\">Skills</mark> are directly observable, practiced capabilities to perform specific tasks (e.g., SQL querying, drafting a JD).</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">A • ABILITIES</span>    <h4>Enduring Cognitive &amp; Physical Capacity</h4>    <p><mark class=\"kw kw-cyan\">Abilities</mark> are broad, stable capacities applied across many tasks (e.g., deductive reasoning, spatial orientation).</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">O • OTHER (OCEAN)</span>    <h4>Personality, Values &amp; Interests</h4>    <p>Other Characteristics include personality traits (Big Five OCEAN), certifications, and work preferences.</p>  </div></div>"
        },
        {
          "badge": "RULES & TAXONOMIES",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Never drop an infrequent task if failure has catastrophic consequences—like emergency response!",
          "title": "Evaluating Work Activities & Big Five (OCEAN)",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">WA RATING RULE</span>    <h4>Importance × Frequency</h4>    <p>WAs are rated on <mark class=\"kw kw-yellow\">Importance</mark> to job success and <mark class=\"kw kw-lime\">Frequency</mark> of execution. Infrequent but high-consequence tasks must still be kept.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">BIG FIVE OCEAN</span>    <h4>Personality Predictors</h4>    <p>Openness, <mark class=\"kw kw-pink\">Conscientiousness</mark> (strongest predictor in detail-oriented roles), Extraversion (vital in customer-facing roles), Agreeableness, and Neuroticism.</p>  </div></div>"
        },
        {
          "badge": "COMPARISON MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Notice the contrast: Skills are directly observable on the job; Abilities are inferred!",
          "title": "Skill vs. Ability Comparison",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Criteria</th><th>Skill</th><th>Ability</th></tr></thead>  <tbody>    <tr><td><strong>Definition</strong></td><td>Learned proficiency in a specific task</td><td>General capacity to perform a wide range of tasks</td></tr>    <tr><td><strong>Development</strong></td><td>Acquired via training, practice &amp; experience</td><td>Often innate or developed broadly over time</td></tr>    <tr><td><strong>Observability</strong></td><td><mark class=\"kw kw-lime\">Directly observable</mark> on the job</td><td><mark class=\"kw kw-yellow\">Indirectly observed</mark> &amp; inferred</td></tr>    <tr><td><strong>Example</strong></td><td>Drafting a JD, coding in Python</td><td>Analytical reasoning, strategic problem-solving</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "WORKED EXAMPLE",
          "badgeClass": "badge-pink",
          "bgClass": "card-bg-pink",
          "tip": "Check all 4 tags in this classic exam sentence!",
          "title": "Worked WA Statement Breakdown",
          "html": "<p style=\"font-size:17px;line-height:1.85;\">“Clerical staff uses secret key storage device <mark class=\"kw kw-yellow\">[Tool]</mark> to CREATE <mark class=\"kw kw-lime\">[Action]</mark> a digital signature <mark class=\"kw kw-cyan\">[Outcome]</mark> when approved [Discretion].”</p>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Flip the 3D card to verify your Big Five OCEAN recall!",
          "title": "Active Recall — Part 2 Check",
          "flashcard": {
            "q": "Which Big Five trait is the strongest predictor for detail-oriented audit/compliance roles, and which is vital for customer-facing sales roles?",
            "a": "Conscientiousness is the strongest predictor in detail-oriented/compliance roles, while Extraversion is vital in customer-facing and sales roles."
          }
        }
      ]
    },
    {
      "id": 3,
      "shortTitle": "Part 3: Performance & Context",
      "title": "Part 3 — Workplace Characteristics & Performance Indicators",
      "theme": "theme-purple",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Even two identical job descriptions perform differently depending on the workplace environment!",
          "title": "What Are Workplace Characteristics?",
          "html": "<p><mark class=\"kw kw-yellow\">Workplace Characteristics</mark> are the social, psychological, and cultural conditions surrounding a job—shaped by <mark class=\"kw kw-yellow\">Norms</mark>, <mark class=\"kw kw-cyan\">Climate</mark>, and Organizational Culture—that govern how work is actually executed.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Compare the depth and time horizon of Norms, Climate, and Culture!",
          "title": "The 3 Pillars of Workplace Characteristics",
          "html": "<div class=\"mini-grid-3\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">1 • NORMS</span>    <h4>Unwritten Behavioral Rules</h4>    <p><mark class=\"kw kw-yellow\">Norms</mark> are informal group standards dictating day-to-day conduct (e.g., punctuality, deadlines, meeting etiquette).</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">2 • CLIMATE</span>    <h4>Shared Current Perceptions</h4>    <p><mark class=\"kw kw-cyan\">Climate</mark> reflects employees’ immediate collective perception of support, fairness, and psychological safety to innovate.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">3 • CULTURE</span>    <h4>Deep Underlying Values</h4>    <p><mark class=\"kw kw-pink\">Culture</mark> consists of enduring core assumptions, beliefs, and rituals built over years that define organizational identity.</p>  </div></div>"
        },
        {
          "badge": "BENCHMARK TABLE",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "All 7 KPIs below are the Lesson 1 benchmarks for evaluating a New Hire Sales Representative!",
          "title": "7 Performance Indicators for a New Hire Sales Rep",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>#</th><th>KPI Dimension</th><th>New Hire Benchmark Standard</th></tr></thead>  <tbody>    <tr><td><strong>1</strong></td><td><mark class=\"kw kw-yellow\">Sales Targets</mark></td><td>≥ $50,000 revenue in Q1; ≥ 15 new customer accounts/month</td></tr>    <tr><td><strong>2</strong></td><td><mark class=\"kw kw-lime\">Lead Generation</mark></td><td>Qualify ≥ 50 leads/month; ≥ 20% lead-to-customer conversion in first 3 months</td></tr>    <tr><td><strong>3</strong></td><td><mark class=\"kw kw-cyan\">Customer Engagement</mark></td><td>100% follow-up calls within 48 hours; ≥ 10 client meetings/month</td></tr>    <tr><td><strong>4</strong></td><td>Product Knowledge</td><td>Pass training assessments ≥ 90% in Month 1; ≥ 5 product demos/month</td></tr>    <tr><td><strong>5</strong></td><td>Customer Feedback</td><td>CSAT score ≥ 4.5 / 5.0; Net Promoter Score (NPS) ≥ 30 within 6 months</td></tr>    <tr><td><strong>6</strong></td><td>Reporting &amp; CRM</td><td>Log all CRM activities within 24 hours; submit weekly activity reports</td></tr>    <tr><td><strong>7</strong></td><td>Team Collaboration</td><td>100% attendance at sales meetings; ≥ 1 joint deal collaboration/month</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Test yourself on Climate vs. Culture before moving to Part 4!",
          "title": "Active Recall — Part 3 Check",
          "flashcard": {
            "q": "How does Organizational Climate differ from Organizational Culture?",
            "a": "Climate is the current, surface-level shared perception of support, safety, and policies (which can shift quickly), whereas Culture is the deep, enduring system of core values, rituals, and assumptions built over years."
          }
        }
      ]
    },
    {
      "id": 4,
      "shortTitle": "Part 4: Job Design",
      "title": "Part 4 — Job Design & Job Redesign Strategies",
      "theme": "theme-lime",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Job Design structures tasks to maximize both organizational efficiency and employee motivation.",
          "title": "What is Job Design?",
          "html": "<p><mark class=\"kw kw-yellow\">Job Design</mark> is the deliberate structuring of <mark class=\"kw kw-lime\">Work Tasks</mark>, <mark class=\"kw kw-cyan\">Responsibilities</mark>, Autonomy, and Workflow Relationships to align operational productivity with employee motivation and well-being.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Distinguish carefully between Horizontal Loading (Enlargement) and Vertical Loading (Enrichment)!",
          "title": "The 3 Core Job Redesign Approaches",
          "html": "<div class=\"mini-grid-3\">  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">1 • ROTATION</span>    <h4>Job Rotation</h4>    <p>Periodically shifting workers across <mark class=\"kw kw-cyan\">peer-level roles</mark> to reduce boredom, prevent repetitive strain, and build cross-training.</p>  </div>  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">2 • HORIZONTAL LOADING</span>    <h4>Job Enlargement</h4>    <p>Adding <mark class=\"kw kw-yellow\">more tasks of the same difficulty</mark> (expanding task variety horizontally without adding decision authority).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">3 • VERTICAL LOADING</span>    <h4>Job Enrichment</h4>    <p>Adding <mark class=\"kw kw-lime\">planning, autonomy &amp; control</mark> vertically—giving employees ownership over how work is done.</p>  </div></div>"
        },
        {
          "badge": "COMPARISON MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "See how a Customer Service Rep role transforms across all 5 Job Design elements!",
          "title": "Case Transformation: Customer Service Rep (Before vs. After)",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Job Element</th><th>Before Redesign</th><th>After Redesign</th></tr></thead>  <tbody>    <tr><td><strong>Task Variety</strong></td><td>Phone inquiries only</td><td><mark class=\"kw kw-cyan\">Phone, email &amp; chat support</mark>; returns; sales collaboration</td></tr>    <tr><td><strong>Autonomy</strong></td><td>Zero authority; escalates all issues</td><td><mark class=\"kw kw-lime\">Resolves minor issues independently</mark>; suggests process fixes</td></tr>    <tr><td><strong>Feedback</strong></td><td>Rare informal comments</td><td><mark class=\"kw kw-yellow\">Monthly reviews</mark> on call handling, CSAT ratings &amp; ideas</td></tr>    <tr><td><strong>Skill Variety</strong></td><td>Basic product info only</td><td>Technical product mastery + empathy &amp; conflict resolution</td></tr>    <tr><td><strong>Task Significance</strong></td><td>Viewed as routine clerical work</td><td>Recognized as critical driver of brand loyalty</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-pink",
          "bgClass": "card-bg-pink",
          "tip": "Horizontal = more tasks at the same level; Vertical = deeper autonomy and ownership!",
          "title": "Active Recall — Part 4 Check",
          "flashcard": {
            "q": "Why does Job Enrichment generally produce stronger intrinsic motivation than Job Enlargement?",
            "a": "Job Enlargement only adds horizontal tasks of the same complexity, whereas Job Enrichment adds vertical responsibility, decision-making autonomy, and direct performance feedback."
          }
        }
      ]
    },
    {
      "id": 5,
      "shortTitle": "Part 5: JCM & MPS",
      "title": "Part 5 — Hackman & Oldham’s Job Characteristics Model (JCM)",
      "theme": "theme-pink",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "JCM links 5 core job dimensions through 3 psychological states to 4 positive work outcomes!",
          "title": "Hackman & Oldham’s Job Characteristics Model (JCM)",
          "html": "<p>The <mark class=\"kw kw-yellow\">Job Characteristics Model (JCM)</mark> states that five core job dimensions—<mark class=\"kw kw-yellow\">Skill Variety</mark>, <mark class=\"kw kw-yellow\">Task Identity</mark>, Task Significance, Autonomy, and Feedback—trigger three critical psychological states that drive high intrinsic motivation and low turnover.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Notice how the first 3 dimensions combine to create Meaningfulness, while Autonomy and Feedback each map 1-to-1!",
          "title": "The 5 Core Dimensions → 3 Psychological States → Outcomes",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">STATE 1 • MEANINGFULNESS</span>    <h4>Skill Variety + Task Identity + Task Significance</h4>    <p>Driven by <mark class=\"kw kw-yellow\">Skill Variety</mark> (diverse talents), <mark class=\"kw kw-yellow\">Task Identity</mark> (whole piece of work), and <mark class=\"kw kw-yellow\">Task Significance</mark> (impact on others).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">STATE 2 • RESPONSIBILITY</span>    <h4>Driven by Autonomy</h4>    <p>Autonomy (freedom in scheduling &amp; methods) creates experienced responsibility for work outcomes.</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">STATE 3 • KNOWLEDGE OF RESULTS</span>    <h4>Driven by Feedback</h4>    <p>Feedback from the job itself gives direct, clear data on performance effectiveness.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">STAGE 4 • WORK OUTCOMES</span>    <h4>Moderated by Growth Need Strength</h4>    <p>Produces High Intrinsic Motivation, High Quality Performance, High Satisfaction, and Low Absenteeism/Turnover.</p>  </div></div>"
        },
        {
          "badge": "INTERACTIVE FORMULA",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Try setting Autonomy or Feedback to 0 in the interactive calculator below to see the multiplicative effect!",
          "title": "Motivating Potential Score (MPS) Formula & Simulator",
          "html": "<p style=\"font-size:16px;margin-bottom:12px;\"><strong>Formula:</strong> <mark class=\"kw kw-yellow\">MPS = [(Skill Variety + Task Identity + Task Significance) ÷ 3] × Autonomy × Feedback</mark></p><div class=\"mini-box card-bg-yellow\" style=\"opacity:1;\">  <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin-bottom:12px;\">    <label style=\"font-size:12px;font-weight:800;\">Skill Variety (0–7)<input type=\"number\" id=\"mps-sv\" min=\"0\" max=\"7\" value=\"6\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Task Identity (0–7)<input type=\"number\" id=\"mps-ti\" min=\"0\" max=\"7\" value=\"3\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Task Significance (0–7)<input type=\"number\" id=\"mps-ts\" min=\"0\" max=\"7\" value=\"6\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Autonomy (0–7)<input type=\"number\" id=\"mps-au\" min=\"0\" max=\"7\" value=\"4\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Feedback (0–7)<input type=\"number\" id=\"mps-fb\" min=\"0\" max=\"7\" value=\"5\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>  </div>  <div style=\"display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;\">    <span style=\"font-size:13px;font-weight:700;\">Meaningfulness Avg: <strong id=\"mps-avg-out\">5.0</strong> / 7</span>    <span class=\"nb-badge badge-pink\" style=\"font-size:14px;padding:6px 14px;\">Calculated MPS = <span id=\"mps-total-out\">100</span> / 343</span>  </div></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Calculate it mentally—watch out for the zero multiplier!",
          "title": "Active Recall — Part 5 Check",
          "flashcard": {
            "q": "If a job scores 7 on Skill Variety, 7 on Task Identity, 7 on Task Significance, 6 on Autonomy, and 0 on Feedback, what is its MPS?",
            "a": "MPS = 0! Because [(7 + 7 + 7) / 3] × 6 × 0 = 7 × 6 × 0 = 0. Both Autonomy and Feedback are multiplicative multipliers in the MPS equation."
          }
        }
      ]
    },
    {
      "id": 6,
      "shortTitle": "Part 6: Case Studies",
      "title": "Part 6 — Applied Case Studies: FreshBite FMCG & Candidate Selection",
      "theme": "theme-ribbon",
      "cards": [
        {
          "badge": "CASE 2 • DIAGNOSIS",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Let's synthesize Parts 1–5 in the FreshBite FMCG case study across Southeast Asia!",
          "title": "FreshBite FMCG — Sales Executive Diagnostic Context",
          "html": "<p>Facing high turnover and low job satisfaction among Sales Executives across Southeast Asia, <mark class=\"kw kw-yellow\">FreshBite FMCG</mark> conducted a Job Analysis that uncovered <mark class=\"kw kw-pink\">unstructured task priorities</mark>, <mark class=\"kw kw-cyan\">zero discount autonomy</mark> (supervisor sign-off required for everything), and low task variety.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Follow FreshBite's 4-step HR intervention from JA diagnosis to Job Rotation, Job Enrichment, and Feedback!",
          "title": "FreshBite 4-Step Job Analysis & Redesign Intervention",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">1 • WORK ACTIVITIES &amp; KSAOs</span>    <h4>Core Role Mapping</h4>    <p>Identified WAs (store visits, distributor negotiation, display checks, reporting) &amp; KSAOs (<mark class=\"kw kw-yellow\">negotiation</mark>, <mark class=\"kw kw-yellow\">product knowledge</mark>, <mark class=\"kw kw-yellow\">time management</mark>).</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">2 • JOB ROTATION</span>    <h4>Cross-Functional Exposure</h4>    <p>Rotated Sales Executives temporarily into marketing and supply chain to reduce monotony and deepen business acumen.</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">3 • JOB ENRICHMENT</span>    <h4>Decision-Making Autonomy</h4>    <p>Granted authority to negotiate discounts within a defined range and resolve retail client issues independently.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">4 • FEEDBACK &amp; IMPACT</span>    <h4>Structured Coaching Loops</h4>    <p>Added regular constructive performance feedback, boosting motivation, retention, and sales results.</p>  </div></div>"
        },
        {
          "badge": "CASE 1 • SELECTION MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Compare Candidate A vs. Candidate B for the newly established education company!",
          "title": "Digital Marketing Officer Selection: Candidate A vs. Candidate B",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Selection Factor</th><th>Candidate A (20M VND)</th><th>Candidate B (12M VND)</th></tr></thead>  <tbody>    <tr><td><strong>Background</strong></td><td>3 yrs Marketing experience in large firm; Business English degree</td><td>Fresh Marketing graduate from top university</td></tr>    <tr><td><strong>Core Strengths</strong></td><td>Strong communication, time management under pressure, strategic/analytical thinking, teamwork</td><td>Hands-on SEO, content, PPC, Google AdWords, InDesign &amp; digital tools</td></tr>    <tr><td><strong>Key Limitation</strong></td><td>Higher salary requirement (20M VND)</td><td>Timid communication; difficulty collaborating in teams</td></tr>    <tr><td><strong>Hiring Verdict</strong></td><td><mark class=\"kw kw-lime\">Best for immediate impact &amp; building foundation</mark></td><td><mark class=\"kw kw-pink\">Viable only if firm can mentor &amp; prefers lower cost</mark></td></tr>  </tbody></table></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Final recall check across the entire Lesson 1 module!",
          "title": "Active Recall — Part 6 Mastery Check",
          "flashcard": {
            "q": "Which two job redesign interventions did FreshBite FMCG pair with regular feedback to reduce Sales Executive turnover?",
            "a": "Job Rotation (temporary stints in marketing and supply chain) and Job Enrichment (granting authority to negotiate discounts within a defined range)."
          }
        }
      ]
    }
  ],
  "questions": [
    {
      "id": "q1",
      "partId": 1,
      "partLabel": "Part 1: Nature & Role",
      "type": "mcq",
      "prompt": "Which HR document translates Job Analysis data into worker-oriented human qualifications (KSAOs) needed to perform a role?",
      "options": [
        "Job Description (JD)",
        "Job Specification (JS)",
        "Organizational Chart",
        "Performance Appraisal Form"
      ],
      "answer": 1,
      "explanation": "A Job Specification (JS) focuses on worker-oriented attributes (Knowledge, Skills, Abilities, and Other characteristics), whereas a Job Description (JD) focuses on work-oriented duties and context."
    },
    {
      "id": "q2",
      "partId": 1,
      "partLabel": "Part 1: Nature & Role",
      "type": "tf",
      "prompt": "True or False: Job Analysis is conducted primarily to evaluate individual employee personality rather than providing a foundation for recruitment, training, and compensation.",
      "options": [
        "True",
        "False"
      ],
      "answer": 1,
      "explanation": "False. Job Analysis is a systematic process identifying tasks, competencies, performance criteria, and work context to support all major HR practices."
    },
    {
      "id": "q3",
      "partId": 1,
      "partLabel": "Part 1: Nature & Role",
      "type": "mcq",
      "prompt": "Which of the following is one of the 6 core data categories collected during a comprehensive Job Analysis?",
      "options": [
        "Competitor stock prices",
        "Interactions with machines, materials, and tools",
        "Shareholder dividend schedules",
        "Macroeconomic inflation forecasts"
      ],
      "answer": 1,
      "explanation": "Lesson 1 specifies 6 data categories: job-oriented behaviors, worker-oriented behaviors, interactions with machines/materials/tools, performance evaluation methods, job context, and personnel requirements."
    },
    {
      "id": "q4",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "mcq",
      "prompt": "Which four elements form a complete Work Activity (WA) statement?",
      "options": [
        "Salary grade, job title, department, and supervisor name",
        "Action verb, tools/equipment used, outcome/result, and level of discretion",
        "Education degree, years of experience, age, and certifications",
        "Mission statement, vision statement, KPIs, and bonus structure"
      ],
      "answer": 1,
      "explanation": "Every Work Activity (WA) statement specifies: (1) an observable action verb, (2) tools or equipment used, (3) the outcome/result, and (4) the amount of discretion allowed."
    },
    {
      "id": "q5",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "mcq",
      "prompt": "How does a Skill differ from an Ability in the KSA framework?",
      "options": [
        "Skills are innate and unobservable; abilities are learned in a single day",
        "Skills are learned task-specific proficiencies that are directly observable; abilities are broader capacities inferred across tasks",
        "Abilities only apply to manual factory jobs; skills only apply to CEOs",
        "There is no difference between skills and abilities"
      ],
      "answer": 1,
      "explanation": "Skills are learned proficiencies in a specific task that are directly observable; Abilities are general capacities across a range of tasks that are indirectly inferred."
    },
    {
      "id": "q6",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "fitb",
      "prompt": "In the Big Five (OCEAN) personality framework, which trait is most strongly associated with success in detail-oriented roles?",
      "acceptableAnswers": [
        "conscientiousness"
      ],
      "displayAnswer": "Conscientiousness",
      "explanation": "Conscientiousness strongly predicts success in detail-oriented roles, whereas Extraversion is particularly important in customer-facing positions."
    },
    {
      "id": "q7",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "tf",
      "prompt": "True or False: Infrequent tasks should be excluded from a Work Activity list even if they carry critical consequences when they occur.",
      "options": [
        "True",
        "False"
      ],
      "answer": 1,
      "explanation": "False. Work Activities are evaluated on both Frequency and Importance; infrequent but critical tasks must be included because of their high impact."
    },
    {
      "id": "q8",
      "partId": 3,
      "partLabel": "Part 3: Performance & Context",
      "type": "mcq",
      "prompt": "According to the New Hire Sales Representative standards in Lesson 1, within how many hours must follow-up calls be made to 100% of leads?",
      "options": [
        "12 hours",
        "24 hours",
        "48 hours",
        "72 hours"
      ],
      "answer": 2,
      "explanation": "Follow-up calls must be completed to 100% of leads within 48 hours of initial contact (while CRM updates must be logged within 24 hours)."
    },
    {
      "id": "q9",
      "partId": 3,
      "partLabel": "Part 3: Performance & Context",
      "type": "mcq",
      "prompt": "Which workplace characteristic reflects deep, enduring core values and rituals built over years?",
      "options": [
        "Performance Norms",
        "Innovative Climate",
        "Organizational Culture",
        "Behavioral Norms"
      ],
      "answer": 2,
      "explanation": "Organizational Culture encompasses deep underlying values, beliefs, and rituals built over years, whereas Climate reflects immediate shared perceptions."
    },
    {
      "id": "q10",
      "partId": 3,
      "partLabel": "Part 3: Performance & Context",
      "type": "fitb",
      "prompt": "What is the minimum Q1 sales revenue target (in dollars, e.g. 50000) required for a New Hire Sales Representative?",
      "acceptableAnswers": [
        "50000",
        "$50000",
        "$50,000",
        "50,000"
      ],
      "displayAnswer": "$50,000",
      "explanation": "The New Hire Sales Representative standard requires achieving at least $50,000 in sales revenue within Q1 and 15 new accounts per month."
    },
    {
      "id": "q11",
      "partId": 4,
      "partLabel": "Part 4: Job Design",
      "type": "mcq",
      "prompt": "Which job design approach expands a job vertically by giving employees greater autonomy, planning control, and decision-making authority?",
      "options": [
        "Job Enlargement",
        "Job Enrichment",
        "Job Simplification",
        "Job Rotation"
      ],
      "answer": 1,
      "explanation": "Job Enrichment adds vertical depth (autonomy, responsibility, decision authority), whereas Job Enlargement adds horizontal task variety at the same level."
    },
    {
      "id": "q12",
      "partId": 4,
      "partLabel": "Part 4: Job Design",
      "type": "mcq",
      "prompt": "In the Customer Service Representative (CSR) redesign example, which change illustrates increased Autonomy?",
      "options": [
        "Answering inquiries via email and chat in addition to phone",
        "Resolving minor customer issues independently without escalating to supervisors",
        "Receiving monthly CSAT performance reviews",
        "Attending empathy training workshops"
      ],
      "answer": 1,
      "explanation": "Allowing CSRs to resolve minor issues independently and suggest process improvements directly increases job Autonomy."
    },
    {
      "id": "q13",
      "partId": 4,
      "partLabel": "Part 4: Job Design",
      "type": "tf",
      "prompt": "True or False: Job Enlargement increases the number of tasks at the same responsibility level without necessarily increasing decision-making autonomy.",
      "options": [
        "True",
        "False"
      ],
      "answer": 0,
      "explanation": "True. Job Enlargement is horizontal loading—adding more varied tasks at the same organizational tier."
    },
    {
      "id": "q14",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "mcq",
      "prompt": "In Hackman & Oldham’s Job Characteristics Model (JCM), which three dimensions combine to produce Experienced Meaningfulness of the Work?",
      "options": [
        "Autonomy, Feedback, and Pay",
        "Skill Variety, Task Identity, and Task Significance",
        "Job Rotation, Job Enlargement, and Supervision",
        "Knowledge, Skills, and Abilities"
      ],
      "answer": 1,
      "explanation": "Skill Variety, Task Identity, and Task Significance jointly determine Experienced Meaningfulness of the Work."
    },
    {
      "id": "q15",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "mcq",
      "prompt": "If a job scores 6 on Skill Variety, 6 on Task Identity, 6 on Task Significance, 5 on Autonomy, and 0 on Feedback, what is its Motivating Potential Score (MPS)?",
      "options": [
        "180",
        "30",
        "6",
        "0"
      ],
      "answer": 3,
      "explanation": "Because MPS = [(SV + TI + TS) / 3] × Autonomy × Feedback, a score of 0 on Feedback multiplies the entire equation by zero, yielding MPS = 0."
    },
    {
      "id": "q16",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "fitb",
      "prompt": "Calculate the MPS when Skill Variety = 6, Task Identity = 3, Task Significance = 6, Autonomy = 4, and Feedback = 5.",
      "acceptableAnswers": [
        "100"
      ],
      "displayAnswer": "100",
      "explanation": "MPS = [(6 + 3 + 6) / 3] × 4 × 5 = (15 / 3) × 20 = 5 × 20 = 100."
    },
    {
      "id": "q17",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "mcq",
      "prompt": "Which Critical Psychological State is directly triggered by the core dimension of Autonomy?",
      "options": [
        "Experienced Meaningfulness of the Work",
        "Experienced Responsibility for Outcomes of the Work",
        "Knowledge of the Actual Results of Work Activities",
        "Organizational Culture Alignment"
      ],
      "answer": 1,
      "explanation": "Autonomy fosters Experienced Responsibility for Outcomes of the Work, while Feedback produces Knowledge of Actual Results."
    },
    {
      "id": "q18",
      "partId": 6,
      "partLabel": "Part 6: Case Studies",
      "type": "mcq",
      "prompt": "In the FreshBite FMCG case study, how did management apply Job Enrichment to the Sales Executive role?",
      "options": [
        "By moving sales executives temporarily into supply chain and marketing",
        "By granting authority to negotiate discounts within a defined range and make client decisions",
        "By requiring supervisor sign-off on every retail store visit",
        "By cutting customer feedback reviews"
      ],
      "answer": 1,
      "explanation": "FreshBite applied Job Rotation (temporary stints in marketing and supply chain) AND Job Enrichment (authority to negotiate discounts within a defined range)."
    },
    {
      "id": "q19",
      "partId": 6,
      "partLabel": "Part 6: Case Studies",
      "type": "mcq",
      "prompt": "In the Digital Marketing Officer case for a newly established education company, why is Candidate A preferred when immediate impact is critical?",
      "options": [
        "Candidate A accepts a lower salary of 12 million VND",
        "Candidate A has 3 years of marketing experience, strong communication, strategic thinking, and stress resilience",
        "Candidate A is a recent graduate who needs extensive supervision",
        "Candidate A refuses to work in teams"
      ],
      "answer": 1,
      "explanation": "Candidate A has 3 years of large-scale marketing experience, strategic/analytical thinking, and strong communication to build a marketing foundation independently."
    },
    {
      "id": "q20",
      "partId": 6,
      "partLabel": "Part 6: Case Studies",
      "type": "tf",
      "prompt": "True or False: At FreshBite FMCG, conducting a Job Analysis before redesigning the Sales Executive role helped pinpoint lack of task structure, low autonomy, and low task variety.",
      "options": [
        "True",
        "False"
      ],
      "answer": 0,
      "explanation": "True. Job Analysis diagnosed those three structural issues first, enabling targeted Job Rotation, Job Enrichment, and feedback improvements."
    }
  ]
}$hrm_seed$::jsonb, $hrm_seed${
  "id": "hrm1118e-job-analysis",
  "courseCode": "HRM1118E",
  "title": "Job Analysis",
  "parts": [
    {
      "id": 1,
      "shortTitle": "Part 1: Nature & Role",
      "title": "Part 1 — Nature & Strategic Role of Job Analysis",
      "theme": "theme-ribbon",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Start here! Job Analysis investigates the role itself—never the personal traits of the individual currently sitting in it.",
          "title": "What is Job Analysis?",
          "html": "<p><mark class=\"kw kw-yellow\">Job Analysis (JA)</mark> is a systematic investigative process for collecting, analyzing, and organizing information about a job’s <mark class=\"kw kw-yellow\">Tasks &amp; Duties</mark>, <mark class=\"kw kw-yellow\">Required Competencies (KSAOs)</mark>, Performance Criteria, and Work Context.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Exams frequently test the 6 Core Data Categories collected during Job Analysis. Group them into these 4 pairs!",
          "title": "The 6 Core Data Categories of Job Analysis",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">1 &amp; 2 • BEHAVIORS</span>    <h4>Job- &amp; Worker-Oriented Behaviors</h4>    <p>Captures <mark class=\"kw kw-yellow\">1. Job-oriented behaviors</mark> (tasks &amp; procedures) and <mark class=\"kw kw-yellow\">2. Worker-oriented behaviors</mark> (decision-making &amp; supervision).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">3 • TOOLS &amp; MATERIALS</span>    <h4>Machines, Materials &amp; Equipment</h4>    <p>Documents <mark class=\"kw kw-lime\">3. Interactions with machines, materials &amp; tools</mark>—identifying software, machinery, and gear operated.</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">4 • EVALUATION</span>    <h4>Performance Evaluation Methods</h4>    <p>Establishes 4. Performance evaluation methods including productivity quotas, quality standards, and error thresholds.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">5 &amp; 6 • CONTEXT &amp; KSAO</span>    <h4>Job Context &amp; Personnel Requirements</h4>    <p>Records 5. Job context (working conditions &amp; pay) and 6. Personnel requirements (skills, abilities &amp; traits).</p>  </div></div>"
        },
        {
          "badge": "COMPARISON MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Remember the golden pair of JA outputs: Job Description covers the role; Job Specification covers the human.",
          "title": "Job Description (JD) vs. Job Specification (JS)",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Dimension</th><th>Job Description (JD)</th><th>Job Specification (JS)</th></tr></thead>  <tbody>    <tr><td><strong>Core Focus</strong></td><td><mark class=\"kw kw-cyan\">What the job entails</mark> (tasks, duties, reporting lines)</td><td><mark class=\"kw kw-yellow\">What the person needs</mark> (minimum KSAOs)</td></tr>    <tr><td><strong>Orientation</strong></td><td>Work- &amp; task-oriented</td><td>Worker- &amp; attribute-oriented</td></tr>    <tr><td><strong>Primary HR Use</strong></td><td>Workforce planning, KPIs &amp; job grading</td><td>Resume screening, testing &amp; selection</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "STRATEGIC IMPACT",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Job Analysis is the single source of truth feeding every downstream HR function!",
          "title": "Strategic HR Functions Powered by Job Analysis",
          "html": "<p>Accurate JA directly drives <mark class=\"kw kw-lime\">Recruitment &amp; Selection</mark> (valid interview rubrics), <mark class=\"kw kw-yellow\">Training &amp; Development</mark> (closing skill gaps), <mark class=\"kw kw-cyan\">Performance Appraisal</mark> (objective KPIs), Compensation &amp; Job Evaluation (internal pay equity), and Legal Compliance (job-related hiring standards).</p>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-pink",
          "bgClass": "card-bg-pink",
          "tip": "Tap the 3D flashcard below to flip it and test your recall before advancing to Part 2!",
          "title": "Active Recall — Part 1 Check",
          "flashcard": {
            "q": "What is the key difference between a Job Description (JD) and a Job Specification (JS)?",
            "a": "A Job Description (JD) defines the role's tasks, duties, responsibilities, and working conditions, whereas a Job Specification (JS) defines the minimum human KSAOs (Knowledge, Skills, Abilities, Other Characteristics) required to perform that role."
          }
        }
      ]
    },
    {
      "id": 2,
      "shortTitle": "Part 2: WA & KSAO",
      "title": "Part 2 — Work Activities (WA) & the KSAO / Big Five Framework",
      "theme": "theme-cyan",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Every single Work Activity statement must include all 4 structural parts!",
          "title": "Work Activity (WA) & Its 4 Structural Parts",
          "html": "<p>A <mark class=\"kw kw-yellow\">Work Activity (WA)</mark> is the smallest unit into which work can be divided without analyzing separate physical motions or mental processes. Every well-written WA statement contains: <mark class=\"kw kw-lime\">Action Verb</mark>, <mark class=\"kw kw-yellow\">Tools/Equipment</mark>, Outcome, and Level of Discretion.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "KSAO translates observable work tasks into measurable human attributes.",
          "title": "The KSAO Competency Model",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">K • KNOWLEDGE</span>    <h4>Organized Factual &amp; Procedural Info</h4>    <p><mark class=\"kw kw-yellow\">Knowledge</mark> is inferred cognitive mastery of rules, concepts, and procedures (e.g., labor law, accounting standards).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">S • SKILLS</span>    <h4>Learned Task Proficiency</h4>    <p><mark class=\"kw kw-lime\">Skills</mark> are directly observable, practiced capabilities to perform specific tasks (e.g., SQL querying, drafting a JD).</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">A • ABILITIES</span>    <h4>Enduring Cognitive &amp; Physical Capacity</h4>    <p><mark class=\"kw kw-cyan\">Abilities</mark> are broad, stable capacities applied across many tasks (e.g., deductive reasoning, spatial orientation).</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">O • OTHER (OCEAN)</span>    <h4>Personality, Values &amp; Interests</h4>    <p>Other Characteristics include personality traits (Big Five OCEAN), certifications, and work preferences.</p>  </div></div>"
        },
        {
          "badge": "RULES & TAXONOMIES",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Never drop an infrequent task if failure has catastrophic consequences—like emergency response!",
          "title": "Evaluating Work Activities & Big Five (OCEAN)",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">WA RATING RULE</span>    <h4>Importance × Frequency</h4>    <p>WAs are rated on <mark class=\"kw kw-yellow\">Importance</mark> to job success and <mark class=\"kw kw-lime\">Frequency</mark> of execution. Infrequent but high-consequence tasks must still be kept.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">BIG FIVE OCEAN</span>    <h4>Personality Predictors</h4>    <p>Openness, <mark class=\"kw kw-pink\">Conscientiousness</mark> (strongest predictor in detail-oriented roles), Extraversion (vital in customer-facing roles), Agreeableness, and Neuroticism.</p>  </div></div>"
        },
        {
          "badge": "COMPARISON MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Notice the contrast: Skills are directly observable on the job; Abilities are inferred!",
          "title": "Skill vs. Ability Comparison",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Criteria</th><th>Skill</th><th>Ability</th></tr></thead>  <tbody>    <tr><td><strong>Definition</strong></td><td>Learned proficiency in a specific task</td><td>General capacity to perform a wide range of tasks</td></tr>    <tr><td><strong>Development</strong></td><td>Acquired via training, practice &amp; experience</td><td>Often innate or developed broadly over time</td></tr>    <tr><td><strong>Observability</strong></td><td><mark class=\"kw kw-lime\">Directly observable</mark> on the job</td><td><mark class=\"kw kw-yellow\">Indirectly observed</mark> &amp; inferred</td></tr>    <tr><td><strong>Example</strong></td><td>Drafting a JD, coding in Python</td><td>Analytical reasoning, strategic problem-solving</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "WORKED EXAMPLE",
          "badgeClass": "badge-pink",
          "bgClass": "card-bg-pink",
          "tip": "Check all 4 tags in this classic exam sentence!",
          "title": "Worked WA Statement Breakdown",
          "html": "<p style=\"font-size:17px;line-height:1.85;\">“Clerical staff uses secret key storage device <mark class=\"kw kw-yellow\">[Tool]</mark> to CREATE <mark class=\"kw kw-lime\">[Action]</mark> a digital signature <mark class=\"kw kw-cyan\">[Outcome]</mark> when approved [Discretion].”</p>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Flip the 3D card to verify your Big Five OCEAN recall!",
          "title": "Active Recall — Part 2 Check",
          "flashcard": {
            "q": "Which Big Five trait is the strongest predictor for detail-oriented audit/compliance roles, and which is vital for customer-facing sales roles?",
            "a": "Conscientiousness is the strongest predictor in detail-oriented/compliance roles, while Extraversion is vital in customer-facing and sales roles."
          }
        }
      ]
    },
    {
      "id": 3,
      "shortTitle": "Part 3: Performance & Context",
      "title": "Part 3 — Workplace Characteristics & Performance Indicators",
      "theme": "theme-purple",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Even two identical job descriptions perform differently depending on the workplace environment!",
          "title": "What Are Workplace Characteristics?",
          "html": "<p><mark class=\"kw kw-yellow\">Workplace Characteristics</mark> are the social, psychological, and cultural conditions surrounding a job—shaped by <mark class=\"kw kw-yellow\">Norms</mark>, <mark class=\"kw kw-cyan\">Climate</mark>, and Organizational Culture—that govern how work is actually executed.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Compare the depth and time horizon of Norms, Climate, and Culture!",
          "title": "The 3 Pillars of Workplace Characteristics",
          "html": "<div class=\"mini-grid-3\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">1 • NORMS</span>    <h4>Unwritten Behavioral Rules</h4>    <p><mark class=\"kw kw-yellow\">Norms</mark> are informal group standards dictating day-to-day conduct (e.g., punctuality, deadlines, meeting etiquette).</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">2 • CLIMATE</span>    <h4>Shared Current Perceptions</h4>    <p><mark class=\"kw kw-cyan\">Climate</mark> reflects employees’ immediate collective perception of support, fairness, and psychological safety to innovate.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">3 • CULTURE</span>    <h4>Deep Underlying Values</h4>    <p><mark class=\"kw kw-pink\">Culture</mark> consists of enduring core assumptions, beliefs, and rituals built over years that define organizational identity.</p>  </div></div>"
        },
        {
          "badge": "BENCHMARK TABLE",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "All 7 KPIs below are the Lesson 1 benchmarks for evaluating a New Hire Sales Representative!",
          "title": "7 Performance Indicators for a New Hire Sales Rep",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>#</th><th>KPI Dimension</th><th>New Hire Benchmark Standard</th></tr></thead>  <tbody>    <tr><td><strong>1</strong></td><td><mark class=\"kw kw-yellow\">Sales Targets</mark></td><td>≥ $50,000 revenue in Q1; ≥ 15 new customer accounts/month</td></tr>    <tr><td><strong>2</strong></td><td><mark class=\"kw kw-lime\">Lead Generation</mark></td><td>Qualify ≥ 50 leads/month; ≥ 20% lead-to-customer conversion in first 3 months</td></tr>    <tr><td><strong>3</strong></td><td><mark class=\"kw kw-cyan\">Customer Engagement</mark></td><td>100% follow-up calls within 48 hours; ≥ 10 client meetings/month</td></tr>    <tr><td><strong>4</strong></td><td>Product Knowledge</td><td>Pass training assessments ≥ 90% in Month 1; ≥ 5 product demos/month</td></tr>    <tr><td><strong>5</strong></td><td>Customer Feedback</td><td>CSAT score ≥ 4.5 / 5.0; Net Promoter Score (NPS) ≥ 30 within 6 months</td></tr>    <tr><td><strong>6</strong></td><td>Reporting &amp; CRM</td><td>Log all CRM activities within 24 hours; submit weekly activity reports</td></tr>    <tr><td><strong>7</strong></td><td>Team Collaboration</td><td>100% attendance at sales meetings; ≥ 1 joint deal collaboration/month</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Test yourself on Climate vs. Culture before moving to Part 4!",
          "title": "Active Recall — Part 3 Check",
          "flashcard": {
            "q": "How does Organizational Climate differ from Organizational Culture?",
            "a": "Climate is the current, surface-level shared perception of support, safety, and policies (which can shift quickly), whereas Culture is the deep, enduring system of core values, rituals, and assumptions built over years."
          }
        }
      ]
    },
    {
      "id": 4,
      "shortTitle": "Part 4: Job Design",
      "title": "Part 4 — Job Design & Job Redesign Strategies",
      "theme": "theme-lime",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Job Design structures tasks to maximize both organizational efficiency and employee motivation.",
          "title": "What is Job Design?",
          "html": "<p><mark class=\"kw kw-yellow\">Job Design</mark> is the deliberate structuring of <mark class=\"kw kw-lime\">Work Tasks</mark>, <mark class=\"kw kw-cyan\">Responsibilities</mark>, Autonomy, and Workflow Relationships to align operational productivity with employee motivation and well-being.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Distinguish carefully between Horizontal Loading (Enlargement) and Vertical Loading (Enrichment)!",
          "title": "The 3 Core Job Redesign Approaches",
          "html": "<div class=\"mini-grid-3\">  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">1 • ROTATION</span>    <h4>Job Rotation</h4>    <p>Periodically shifting workers across <mark class=\"kw kw-cyan\">peer-level roles</mark> to reduce boredom, prevent repetitive strain, and build cross-training.</p>  </div>  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">2 • HORIZONTAL LOADING</span>    <h4>Job Enlargement</h4>    <p>Adding <mark class=\"kw kw-yellow\">more tasks of the same difficulty</mark> (expanding task variety horizontally without adding decision authority).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">3 • VERTICAL LOADING</span>    <h4>Job Enrichment</h4>    <p>Adding <mark class=\"kw kw-lime\">planning, autonomy &amp; control</mark> vertically—giving employees ownership over how work is done.</p>  </div></div>"
        },
        {
          "badge": "COMPARISON MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "See how a Customer Service Rep role transforms across all 5 Job Design elements!",
          "title": "Case Transformation: Customer Service Rep (Before vs. After)",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Job Element</th><th>Before Redesign</th><th>After Redesign</th></tr></thead>  <tbody>    <tr><td><strong>Task Variety</strong></td><td>Phone inquiries only</td><td><mark class=\"kw kw-cyan\">Phone, email &amp; chat support</mark>; returns; sales collaboration</td></tr>    <tr><td><strong>Autonomy</strong></td><td>Zero authority; escalates all issues</td><td><mark class=\"kw kw-lime\">Resolves minor issues independently</mark>; suggests process fixes</td></tr>    <tr><td><strong>Feedback</strong></td><td>Rare informal comments</td><td><mark class=\"kw kw-yellow\">Monthly reviews</mark> on call handling, CSAT ratings &amp; ideas</td></tr>    <tr><td><strong>Skill Variety</strong></td><td>Basic product info only</td><td>Technical product mastery + empathy &amp; conflict resolution</td></tr>    <tr><td><strong>Task Significance</strong></td><td>Viewed as routine clerical work</td><td>Recognized as critical driver of brand loyalty</td></tr>  </tbody></table></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-pink",
          "bgClass": "card-bg-pink",
          "tip": "Horizontal = more tasks at the same level; Vertical = deeper autonomy and ownership!",
          "title": "Active Recall — Part 4 Check",
          "flashcard": {
            "q": "Why does Job Enrichment generally produce stronger intrinsic motivation than Job Enlargement?",
            "a": "Job Enlargement only adds horizontal tasks of the same complexity, whereas Job Enrichment adds vertical responsibility, decision-making autonomy, and direct performance feedback."
          }
        }
      ]
    },
    {
      "id": 5,
      "shortTitle": "Part 5: JCM & MPS",
      "title": "Part 5 — Hackman & Oldham’s Job Characteristics Model (JCM)",
      "theme": "theme-pink",
      "cards": [
        {
          "badge": "CORE DEFINITION",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "JCM links 5 core job dimensions through 3 psychological states to 4 positive work outcomes!",
          "title": "Hackman & Oldham’s Job Characteristics Model (JCM)",
          "html": "<p>The <mark class=\"kw kw-yellow\">Job Characteristics Model (JCM)</mark> states that five core job dimensions—<mark class=\"kw kw-yellow\">Skill Variety</mark>, <mark class=\"kw kw-yellow\">Task Identity</mark>, Task Significance, Autonomy, and Feedback—trigger three critical psychological states that drive high intrinsic motivation and low turnover.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Notice how the first 3 dimensions combine to create Meaningfulness, while Autonomy and Feedback each map 1-to-1!",
          "title": "The 5 Core Dimensions → 3 Psychological States → Outcomes",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">STATE 1 • MEANINGFULNESS</span>    <h4>Skill Variety + Task Identity + Task Significance</h4>    <p>Driven by <mark class=\"kw kw-yellow\">Skill Variety</mark> (diverse talents), <mark class=\"kw kw-yellow\">Task Identity</mark> (whole piece of work), and <mark class=\"kw kw-yellow\">Task Significance</mark> (impact on others).</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">STATE 2 • RESPONSIBILITY</span>    <h4>Driven by Autonomy</h4>    <p>Autonomy (freedom in scheduling &amp; methods) creates experienced responsibility for work outcomes.</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">STATE 3 • KNOWLEDGE OF RESULTS</span>    <h4>Driven by Feedback</h4>    <p>Feedback from the job itself gives direct, clear data on performance effectiveness.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">STAGE 4 • WORK OUTCOMES</span>    <h4>Moderated by Growth Need Strength</h4>    <p>Produces High Intrinsic Motivation, High Quality Performance, High Satisfaction, and Low Absenteeism/Turnover.</p>  </div></div>"
        },
        {
          "badge": "INTERACTIVE FORMULA",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Try setting Autonomy or Feedback to 0 in the interactive calculator below to see the multiplicative effect!",
          "title": "Motivating Potential Score (MPS) Formula & Simulator",
          "html": "<p style=\"font-size:16px;margin-bottom:12px;\"><strong>Formula:</strong> <mark class=\"kw kw-yellow\">MPS = [(Skill Variety + Task Identity + Task Significance) ÷ 3] × Autonomy × Feedback</mark></p><div class=\"mini-box card-bg-yellow\" style=\"opacity:1;\">  <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin-bottom:12px;\">    <label style=\"font-size:12px;font-weight:800;\">Skill Variety (0–7)<input type=\"number\" id=\"mps-sv\" min=\"0\" max=\"7\" value=\"6\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Task Identity (0–7)<input type=\"number\" id=\"mps-ti\" min=\"0\" max=\"7\" value=\"3\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Task Significance (0–7)<input type=\"number\" id=\"mps-ts\" min=\"0\" max=\"7\" value=\"6\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Autonomy (0–7)<input type=\"number\" id=\"mps-au\" min=\"0\" max=\"7\" value=\"4\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>    <label style=\"font-size:12px;font-weight:800;\">Feedback (0–7)<input type=\"number\" id=\"mps-fb\" min=\"0\" max=\"7\" value=\"5\" class=\"nb-input\" style=\"padding:7px 10px;margin-top:4px;\" oninput=\"recalcMps()\"/></label>  </div>  <div style=\"display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;\">    <span style=\"font-size:13px;font-weight:700;\">Meaningfulness Avg: <strong id=\"mps-avg-out\">5.0</strong> / 7</span>    <span class=\"nb-badge badge-pink\" style=\"font-size:14px;padding:6px 14px;\">Calculated MPS = <span id=\"mps-total-out\">100</span> / 343</span>  </div></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Calculate it mentally—watch out for the zero multiplier!",
          "title": "Active Recall — Part 5 Check",
          "flashcard": {
            "q": "If a job scores 7 on Skill Variety, 7 on Task Identity, 7 on Task Significance, 6 on Autonomy, and 0 on Feedback, what is its MPS?",
            "a": "MPS = 0! Because [(7 + 7 + 7) / 3] × 6 × 0 = 7 × 6 × 0 = 0. Both Autonomy and Feedback are multiplicative multipliers in the MPS equation."
          }
        }
      ]
    },
    {
      "id": 6,
      "shortTitle": "Part 6: Case Studies",
      "title": "Part 6 — Applied Case Studies: FreshBite FMCG & Candidate Selection",
      "theme": "theme-ribbon",
      "cards": [
        {
          "badge": "CASE 2 • DIAGNOSIS",
          "badgeClass": "badge-yellow",
          "bgClass": "card-bg-yellow",
          "tip": "Let's synthesize Parts 1–5 in the FreshBite FMCG case study across Southeast Asia!",
          "title": "FreshBite FMCG — Sales Executive Diagnostic Context",
          "html": "<p>Facing high turnover and low job satisfaction among Sales Executives across Southeast Asia, <mark class=\"kw kw-yellow\">FreshBite FMCG</mark> conducted a Job Analysis that uncovered <mark class=\"kw kw-pink\">unstructured task priorities</mark>, <mark class=\"kw kw-cyan\">zero discount autonomy</mark> (supervisor sign-off required for everything), and low task variety.</p>"
        },
        {
          "badge": "FRAMEWORK BREAKDOWN",
          "badgeClass": "badge-purple",
          "bgClass": "card-bg-purple",
          "tip": "Follow FreshBite's 4-step HR intervention from JA diagnosis to Job Rotation, Job Enrichment, and Feedback!",
          "title": "FreshBite 4-Step Job Analysis & Redesign Intervention",
          "html": "<div class=\"mini-grid-2\">  <div class=\"mini-box card-bg-yellow\">    <span class=\"nb-badge badge-yellow\">1 • WORK ACTIVITIES &amp; KSAOs</span>    <h4>Core Role Mapping</h4>    <p>Identified WAs (store visits, distributor negotiation, display checks, reporting) &amp; KSAOs (<mark class=\"kw kw-yellow\">negotiation</mark>, <mark class=\"kw kw-yellow\">product knowledge</mark>, <mark class=\"kw kw-yellow\">time management</mark>).</p>  </div>  <div class=\"mini-box card-bg-cyan\">    <span class=\"nb-badge badge-cyan\">2 • JOB ROTATION</span>    <h4>Cross-Functional Exposure</h4>    <p>Rotated Sales Executives temporarily into marketing and supply chain to reduce monotony and deepen business acumen.</p>  </div>  <div class=\"mini-box card-bg-lime\">    <span class=\"nb-badge badge-lime\">3 • JOB ENRICHMENT</span>    <h4>Decision-Making Autonomy</h4>    <p>Granted authority to negotiate discounts within a defined range and resolve retail client issues independently.</p>  </div>  <div class=\"mini-box card-bg-pink\">    <span class=\"nb-badge badge-pink\">4 • FEEDBACK &amp; IMPACT</span>    <h4>Structured Coaching Loops</h4>    <p>Added regular constructive performance feedback, boosting motivation, retention, and sales results.</p>  </div></div>"
        },
        {
          "badge": "CASE 1 • SELECTION MATRIX",
          "badgeClass": "badge-cyan",
          "bgClass": "card-bg-cyan",
          "tip": "Compare Candidate A vs. Candidate B for the newly established education company!",
          "title": "Digital Marketing Officer Selection: Candidate A vs. Candidate B",
          "html": "<div class=\"nb-table-wrap\"><table class=\"nb-table\">  <thead><tr><th>Selection Factor</th><th>Candidate A (20M VND)</th><th>Candidate B (12M VND)</th></tr></thead>  <tbody>    <tr><td><strong>Background</strong></td><td>3 yrs Marketing experience in large firm; Business English degree</td><td>Fresh Marketing graduate from top university</td></tr>    <tr><td><strong>Core Strengths</strong></td><td>Strong communication, time management under pressure, strategic/analytical thinking, teamwork</td><td>Hands-on SEO, content, PPC, Google AdWords, InDesign &amp; digital tools</td></tr>    <tr><td><strong>Key Limitation</strong></td><td>Higher salary requirement (20M VND)</td><td>Timid communication; difficulty collaborating in teams</td></tr>    <tr><td><strong>Hiring Verdict</strong></td><td><mark class=\"kw kw-lime\">Best for immediate impact &amp; building foundation</mark></td><td><mark class=\"kw kw-pink\">Viable only if firm can mentor &amp; prefers lower cost</mark></td></tr>  </tbody></table></div>"
        },
        {
          "badge": "QUICK RECALL CHECK",
          "badgeClass": "badge-lime",
          "bgClass": "card-bg-lime",
          "tip": "Final recall check across the entire Lesson 1 module!",
          "title": "Active Recall — Part 6 Mastery Check",
          "flashcard": {
            "q": "Which two job redesign interventions did FreshBite FMCG pair with regular feedback to reduce Sales Executive turnover?",
            "a": "Job Rotation (temporary stints in marketing and supply chain) and Job Enrichment (granting authority to negotiate discounts within a defined range)."
          }
        }
      ]
    }
  ],
  "questions": [
    {
      "id": "q1",
      "partId": 1,
      "partLabel": "Part 1: Nature & Role",
      "type": "mcq",
      "prompt": "Which HR document translates Job Analysis data into worker-oriented human qualifications (KSAOs) needed to perform a role?",
      "options": [
        "Job Description (JD)",
        "Job Specification (JS)",
        "Organizational Chart",
        "Performance Appraisal Form"
      ],
      "answer": 1,
      "explanation": "A Job Specification (JS) focuses on worker-oriented attributes (Knowledge, Skills, Abilities, and Other characteristics), whereas a Job Description (JD) focuses on work-oriented duties and context."
    },
    {
      "id": "q2",
      "partId": 1,
      "partLabel": "Part 1: Nature & Role",
      "type": "tf",
      "prompt": "True or False: Job Analysis is conducted primarily to evaluate individual employee personality rather than providing a foundation for recruitment, training, and compensation.",
      "options": [
        "True",
        "False"
      ],
      "answer": 1,
      "explanation": "False. Job Analysis is a systematic process identifying tasks, competencies, performance criteria, and work context to support all major HR practices."
    },
    {
      "id": "q3",
      "partId": 1,
      "partLabel": "Part 1: Nature & Role",
      "type": "mcq",
      "prompt": "Which of the following is one of the 6 core data categories collected during a comprehensive Job Analysis?",
      "options": [
        "Competitor stock prices",
        "Interactions with machines, materials, and tools",
        "Shareholder dividend schedules",
        "Macroeconomic inflation forecasts"
      ],
      "answer": 1,
      "explanation": "Lesson 1 specifies 6 data categories: job-oriented behaviors, worker-oriented behaviors, interactions with machines/materials/tools, performance evaluation methods, job context, and personnel requirements."
    },
    {
      "id": "q4",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "mcq",
      "prompt": "Which four elements form a complete Work Activity (WA) statement?",
      "options": [
        "Salary grade, job title, department, and supervisor name",
        "Action verb, tools/equipment used, outcome/result, and level of discretion",
        "Education degree, years of experience, age, and certifications",
        "Mission statement, vision statement, KPIs, and bonus structure"
      ],
      "answer": 1,
      "explanation": "Every Work Activity (WA) statement specifies: (1) an observable action verb, (2) tools or equipment used, (3) the outcome/result, and (4) the amount of discretion allowed."
    },
    {
      "id": "q5",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "mcq",
      "prompt": "How does a Skill differ from an Ability in the KSA framework?",
      "options": [
        "Skills are innate and unobservable; abilities are learned in a single day",
        "Skills are learned task-specific proficiencies that are directly observable; abilities are broader capacities inferred across tasks",
        "Abilities only apply to manual factory jobs; skills only apply to CEOs",
        "There is no difference between skills and abilities"
      ],
      "answer": 1,
      "explanation": "Skills are learned proficiencies in a specific task that are directly observable; Abilities are general capacities across a range of tasks that are indirectly inferred."
    },
    {
      "id": "q6",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "fitb",
      "prompt": "In the Big Five (OCEAN) personality framework, which trait is most strongly associated with success in detail-oriented roles?",
      "acceptableAnswers": [
        "conscientiousness"
      ],
      "displayAnswer": "Conscientiousness",
      "explanation": "Conscientiousness strongly predicts success in detail-oriented roles, whereas Extraversion is particularly important in customer-facing positions."
    },
    {
      "id": "q7",
      "partId": 2,
      "partLabel": "Part 2: WA & KSAO",
      "type": "tf",
      "prompt": "True or False: Infrequent tasks should be excluded from a Work Activity list even if they carry critical consequences when they occur.",
      "options": [
        "True",
        "False"
      ],
      "answer": 1,
      "explanation": "False. Work Activities are evaluated on both Frequency and Importance; infrequent but critical tasks must be included because of their high impact."
    },
    {
      "id": "q8",
      "partId": 3,
      "partLabel": "Part 3: Performance & Context",
      "type": "mcq",
      "prompt": "According to the New Hire Sales Representative standards in Lesson 1, within how many hours must follow-up calls be made to 100% of leads?",
      "options": [
        "12 hours",
        "24 hours",
        "48 hours",
        "72 hours"
      ],
      "answer": 2,
      "explanation": "Follow-up calls must be completed to 100% of leads within 48 hours of initial contact (while CRM updates must be logged within 24 hours)."
    },
    {
      "id": "q9",
      "partId": 3,
      "partLabel": "Part 3: Performance & Context",
      "type": "mcq",
      "prompt": "Which workplace characteristic reflects deep, enduring core values and rituals built over years?",
      "options": [
        "Performance Norms",
        "Innovative Climate",
        "Organizational Culture",
        "Behavioral Norms"
      ],
      "answer": 2,
      "explanation": "Organizational Culture encompasses deep underlying values, beliefs, and rituals built over years, whereas Climate reflects immediate shared perceptions."
    },
    {
      "id": "q10",
      "partId": 3,
      "partLabel": "Part 3: Performance & Context",
      "type": "fitb",
      "prompt": "What is the minimum Q1 sales revenue target (in dollars, e.g. 50000) required for a New Hire Sales Representative?",
      "acceptableAnswers": [
        "50000",
        "$50000",
        "$50,000",
        "50,000"
      ],
      "displayAnswer": "$50,000",
      "explanation": "The New Hire Sales Representative standard requires achieving at least $50,000 in sales revenue within Q1 and 15 new accounts per month."
    },
    {
      "id": "q11",
      "partId": 4,
      "partLabel": "Part 4: Job Design",
      "type": "mcq",
      "prompt": "Which job design approach expands a job vertically by giving employees greater autonomy, planning control, and decision-making authority?",
      "options": [
        "Job Enlargement",
        "Job Enrichment",
        "Job Simplification",
        "Job Rotation"
      ],
      "answer": 1,
      "explanation": "Job Enrichment adds vertical depth (autonomy, responsibility, decision authority), whereas Job Enlargement adds horizontal task variety at the same level."
    },
    {
      "id": "q12",
      "partId": 4,
      "partLabel": "Part 4: Job Design",
      "type": "mcq",
      "prompt": "In the Customer Service Representative (CSR) redesign example, which change illustrates increased Autonomy?",
      "options": [
        "Answering inquiries via email and chat in addition to phone",
        "Resolving minor customer issues independently without escalating to supervisors",
        "Receiving monthly CSAT performance reviews",
        "Attending empathy training workshops"
      ],
      "answer": 1,
      "explanation": "Allowing CSRs to resolve minor issues independently and suggest process improvements directly increases job Autonomy."
    },
    {
      "id": "q13",
      "partId": 4,
      "partLabel": "Part 4: Job Design",
      "type": "tf",
      "prompt": "True or False: Job Enlargement increases the number of tasks at the same responsibility level without necessarily increasing decision-making autonomy.",
      "options": [
        "True",
        "False"
      ],
      "answer": 0,
      "explanation": "True. Job Enlargement is horizontal loading—adding more varied tasks at the same organizational tier."
    },
    {
      "id": "q14",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "mcq",
      "prompt": "In Hackman & Oldham’s Job Characteristics Model (JCM), which three dimensions combine to produce Experienced Meaningfulness of the Work?",
      "options": [
        "Autonomy, Feedback, and Pay",
        "Skill Variety, Task Identity, and Task Significance",
        "Job Rotation, Job Enlargement, and Supervision",
        "Knowledge, Skills, and Abilities"
      ],
      "answer": 1,
      "explanation": "Skill Variety, Task Identity, and Task Significance jointly determine Experienced Meaningfulness of the Work."
    },
    {
      "id": "q15",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "mcq",
      "prompt": "If a job scores 6 on Skill Variety, 6 on Task Identity, 6 on Task Significance, 5 on Autonomy, and 0 on Feedback, what is its Motivating Potential Score (MPS)?",
      "options": [
        "180",
        "30",
        "6",
        "0"
      ],
      "answer": 3,
      "explanation": "Because MPS = [(SV + TI + TS) / 3] × Autonomy × Feedback, a score of 0 on Feedback multiplies the entire equation by zero, yielding MPS = 0."
    },
    {
      "id": "q16",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "fitb",
      "prompt": "Calculate the MPS when Skill Variety = 6, Task Identity = 3, Task Significance = 6, Autonomy = 4, and Feedback = 5.",
      "acceptableAnswers": [
        "100"
      ],
      "displayAnswer": "100",
      "explanation": "MPS = [(6 + 3 + 6) / 3] × 4 × 5 = (15 / 3) × 20 = 5 × 20 = 100."
    },
    {
      "id": "q17",
      "partId": 5,
      "partLabel": "Part 5: JCM & MPS",
      "type": "mcq",
      "prompt": "Which Critical Psychological State is directly triggered by the core dimension of Autonomy?",
      "options": [
        "Experienced Meaningfulness of the Work",
        "Experienced Responsibility for Outcomes of the Work",
        "Knowledge of the Actual Results of Work Activities",
        "Organizational Culture Alignment"
      ],
      "answer": 1,
      "explanation": "Autonomy fosters Experienced Responsibility for Outcomes of the Work, while Feedback produces Knowledge of Actual Results."
    },
    {
      "id": "q18",
      "partId": 6,
      "partLabel": "Part 6: Case Studies",
      "type": "mcq",
      "prompt": "In the FreshBite FMCG case study, how did management apply Job Enrichment to the Sales Executive role?",
      "options": [
        "By moving sales executives temporarily into supply chain and marketing",
        "By granting authority to negotiate discounts within a defined range and make client decisions",
        "By requiring supervisor sign-off on every retail store visit",
        "By cutting customer feedback reviews"
      ],
      "answer": 1,
      "explanation": "FreshBite applied Job Rotation (temporary stints in marketing and supply chain) AND Job Enrichment (authority to negotiate discounts within a defined range)."
    },
    {
      "id": "q19",
      "partId": 6,
      "partLabel": "Part 6: Case Studies",
      "type": "mcq",
      "prompt": "In the Digital Marketing Officer case for a newly established education company, why is Candidate A preferred when immediate impact is critical?",
      "options": [
        "Candidate A accepts a lower salary of 12 million VND",
        "Candidate A has 3 years of marketing experience, strong communication, strategic thinking, and stress resilience",
        "Candidate A is a recent graduate who needs extensive supervision",
        "Candidate A refuses to work in teams"
      ],
      "answer": 1,
      "explanation": "Candidate A has 3 years of large-scale marketing experience, strategic/analytical thinking, and strong communication to build a marketing foundation independently."
    },
    {
      "id": "q20",
      "partId": 6,
      "partLabel": "Part 6: Case Studies",
      "type": "tf",
      "prompt": "True or False: At FreshBite FMCG, conducting a Job Analysis before redesigning the Sales Executive role helped pinpoint lack of task structure, low autonomy, and low task variety.",
      "options": [
        "True",
        "False"
      ],
      "answer": 0,
      "explanation": "True. Job Analysis diagnosed those three structural issues first, enabling targeted Job Rotation, Job Enrichment, and feedback improvements."
    }
  ]
}$hrm_seed$::jsonb, true
on conflict (code) do nothing;

create table if not exists public.generation_jobs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  file_path text not null, source_path text not null, source_hash char(64) not null, source_sha256 char(64), file_name text not null,
  language_mode text not null default 'en' check(language_mode in ('en','bilingual')),
  status text not null default 'queued' check(status in ('queued','extracting','blueprint','building_parts','processing','completed','failed')),
  progress_pct integer not null default 0 check(progress_pct between 0 and 100), progress_percent integer not null default 0 check(progress_percent between 0 and 100), progress_step text not null default 'queued',
  course_id uuid references public.courses(id) on delete set null, error_message text,
  created_at timestamptz not null default now(), completed_at timestamptz
);
alter table public.generation_jobs add column if not exists file_path text;
alter table public.generation_jobs add column if not exists source_path text;
alter table public.generation_jobs add column if not exists source_hash char(64);
alter table public.generation_jobs add column if not exists source_sha256 char(64);
alter table public.generation_jobs add column if not exists file_name text not null default 'upload';
alter table public.generation_jobs add column if not exists language_mode text not null default 'en';
alter table public.generation_jobs add column if not exists progress_pct integer not null default 0;
alter table public.generation_jobs add column if not exists progress_percent integer not null default 0;
alter table public.generation_jobs add column if not exists progress_step text not null default 'queued';
alter table public.generation_jobs drop constraint if exists generation_jobs_status_check;
alter table public.generation_jobs add constraint generation_jobs_status_check check(status in ('queued','extracting','blueprint','building_parts','processing','completed','failed'));
alter table public.generation_jobs drop constraint if exists generation_jobs_language_mode_check;
alter table public.generation_jobs add constraint generation_jobs_language_mode_check check(language_mode in ('en','bilingual'));
alter table public.generation_jobs drop constraint if exists generation_jobs_user_id_source_hash_key;
create index if not exists generation_jobs_user_created_idx on public.generation_jobs(user_id,created_at desc);

create table if not exists public.part_progress (
  user_id uuid not null references auth.users(id) on delete cascade, course_id uuid not null references public.courses(id) on delete cascade,
  part_id text not null, completed boolean not null default false, flashcard_confidence jsonb not null default '{}'::jsonb,
  attempted_count integer not null default 0, correct_count integer not null default 0,
  accuracy numeric(5,2) check(accuracy between 0 and 100), stability_days numeric, difficulty numeric,
  last_reviewed_at timestamptz, next_review_at timestamptz,
  updated_at timestamptz not null default now(), primary key(user_id,course_id,part_id)
);
alter table public.part_progress add column if not exists flashcard_confidence jsonb not null default '{}'::jsonb;
alter table public.part_progress add column if not exists attempted_count integer not null default 0;
alter table public.part_progress add column if not exists correct_count integer not null default 0;
alter table public.part_progress add column if not exists accuracy numeric(5,2);
alter table public.part_progress add column if not exists stability_days numeric;
alter table public.part_progress add column if not exists difficulty numeric;
alter table public.part_progress add column if not exists last_reviewed_at timestamptz;
alter table public.part_progress add column if not exists next_review_at timestamptz;

create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade, chapters_label text not null default '',
  score_pct numeric(5,2) not null default 0 check(score_pct between 0 and 100), correct_count integer not null default 0 check(correct_count>=0),
  total_count integer not null default 0 check(total_count>=0), calibration_pct integer check(calibration_pct between 0 and 100), duration_sec integer not null default 0 check(duration_sec>=0),
  missed_question_ids jsonb not null default '[]'::jsonb, next_review_at timestamptz, answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(), completed_at timestamptz not null default now()
);
alter table public.practice_sessions add column if not exists chapters_label text not null default '';
alter table public.practice_sessions add column if not exists score_pct numeric(5,2) not null default 0;
alter table public.practice_sessions add column if not exists correct_count integer not null default 0;
alter table public.practice_sessions add column if not exists total_count integer not null default 0;
alter table public.practice_sessions add column if not exists calibration_pct integer;
alter table public.practice_sessions add column if not exists duration_sec integer not null default 0;
alter table public.practice_sessions add column if not exists missed_question_ids jsonb not null default '[]'::jsonb;
alter table public.practice_sessions add column if not exists next_review_at timestamptz;

alter table public.courses enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.part_progress enable row level security;
alter table public.practice_sessions enable row level security;
drop policy if exists "course owners and public readers" on public.courses;
create policy "course owners and public readers" on public.courses for select to authenticated using(owner_id=auth.uid() or is_public);
drop policy if exists "owners insert courses" on public.courses;
create policy "owners insert courses" on public.courses for insert to authenticated with check(owner_id=auth.uid());
drop policy if exists "owners update courses" on public.courses;
create policy "owners update courses" on public.courses for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists "owners delete courses" on public.courses;
create policy "owners delete courses" on public.courses for delete to authenticated using(owner_id=auth.uid());
drop policy if exists "owners read generation jobs" on public.generation_jobs;
create policy "owners read generation jobs" on public.generation_jobs for select to authenticated using(user_id=auth.uid());
drop policy if exists "owners manage part progress" on public.part_progress;
create policy "owners manage part progress" on public.part_progress for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists "owners manage practice sessions" on public.practice_sessions;
create policy "owners manage practice sessions" on public.practice_sessions for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

insert into storage.buckets(id,name,public) values('lecture-slides','lecture-slides',false) on conflict(id) do nothing;
drop policy if exists "users manage own lecture slides" on storage.objects;
create policy "users manage own lecture slides" on storage.objects for all to authenticated
using(bucket_id='lecture-slides' and (storage.foldername(name))[1]=auth.uid()::text)
with check(bucket_id='lecture-slides' and (storage.foldername(name))[1]=auth.uid()::text);
