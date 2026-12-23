// Vercel Serverless Function for Creator X AI Assistant
import '../src/services/env-sanitizer.js';
import { supabase } from '../src/services/supabase.js';
import { fetchChatCompletion } from '../src/services/ai-helper.js';

// Safe timeout wrapper that catches late-rejections to prevent unhandled promise rejections on Vercel
function withTimeout<T = any>(promise: PromiseLike<T> | any, ms: number = 3000): Promise<any> {
  const nativePromise = Promise.resolve(promise);
  let timeoutId: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`Timeout of ${ms}ms exceeded`));
    }, ms);
  });

  const raced = Promise.race([
    nativePromise,
    timeoutPromise
  ]);

  // Clean up timeout timer when finished
  raced.then(
    () => clearTimeout(timeoutId),
    () => clearTimeout(timeoutId)
  );

  // Prevent uncaught background rejection if the timeout fires first
  nativePromise.catch((err) => {
    console.warn("[withTimeout] Background promise rejected after timeout/completion:", err);
  });

  return raced;
}

async function isAuthorizedDebugAdmin(req: any): Promise<boolean> {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const passcodeHeader = typeof req.headers?.["x-admin-passcode"] === "string"
    ? req.headers["x-admin-passcode"].trim()
    : "";
  if (configuredPasscode && passcodeHeader && passcodeHeader === configuredPasscode) {
    return true;
  }
  const authHeader = typeof req.headers?.authorization === "string" ? req.headers.authorization : "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    if (token.length > 20) {
      try {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        const email = user?.email?.trim().toLowerCase() || "";
        if (!error && user && (
          email === "ndamulelomakushu63@gmail.com" ||
          email === "admin@creatorx.app" ||
          email === "ndamulelo@creatorx.app"
        )) {
          return true;
        }
      } catch {
        // ignore invalid token
      }
    }
  }
  return false;
}

async function handleDebugOpenAI(req: any, res: any) {
  if (!(await isAuthorizedDebugAdmin(req))) {
    return res.status(403).json({ error: "Access Denied. Administrator authorization required." });
  }

  const results: any = {
    envCheck: {
      hasOpenaiKey: !!process.env.OPENAI_API_KEY,
      hasSupabaseUrl: !!process.env.VITE_SUPABASE_URL,
      hasSupabaseAnonKey: !!process.env.VITE_SUPABASE_ANON_KEY,
    },
    openaiDirectFetchResult: null,
    openaiSdkResult: null,
    errors: []
  };

  const openaiApiKey = process.env.OPENAI_API_KEY;

  if (!openaiApiKey) {
    const msg = "OPENAI_API_KEY is not configured.";
    results.errors.push(msg);
    return res.status(500).json({ error: msg, results });
  }

  // Test 1: Direct Fetch to OpenAI Chat Completion API
  try {
    const url = "https://api.openai.com/v1/chat/completions";
    const headers = {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${openaiApiKey}`
    };
    const bodyPayload = JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a debug assistant." },
        { role: "user", content: "Ping" }
      ],
      temperature: 0.1
    });

    const openAiResponse = await fetch(url, {
      method: "POST",
      headers,
      body: bodyPayload
    });

    const status = openAiResponse.status;
    const responseText = await openAiResponse.text();

    results.openaiDirectFetchResult = {
      status,
      body: responseText
    };

    if (!openAiResponse.ok) {
      results.errors.push(`Direct fetch failed with status ${status}: ${responseText}`);
    }
  } catch (err: any) {
    const errMsg = `Test 1 Crash: ${err.message || err}`;
    results.errors.push({
      message: errMsg,
      stack: err.stack
    });
  }

  // Test 2: SDK initialization and test
  try {
    const OpenAI = (await import('openai')).default;
    const openai = new OpenAI({
      apiKey: openaiApiKey,
    });

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a debug assistant." },
        { role: "user", content: "Ping" }
      ],
      temperature: 0.1
    });

    results.openaiSdkResult = {
      choices: response.choices
    };
  } catch (err: any) {
    const errMsg = `Test 2 Crash: ${err.message || err}`;
    results.errors.push({
      message: errMsg,
      stack: err.stack
    });
  }

  console.log("--- END DEBUG OPENAI ENDPOINT ---");
  return res.status(200).json(results);
}

function parseJsonBody(req: any): Record<string, any> {
  if (!req?.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      console.warn("Failed to parse request body string:", e);
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function safeParseJSON(text: string): any {
  if (!text) return null;
  let clean = text.trim();
  if (clean.startsWith("```")) {
    const firstNewline = clean.indexOf("\n");
    if (firstNewline !== -1) {
      clean = clean.substring(firstNewline + 1);
    }
    if (clean.endsWith("```")) {
      clean = clean.substring(0, clean.length - 3);
    }
    clean = clean.trim();
  }
  try {
    return JSON.parse(clean);
  } catch (e) {
    console.warn("Standard JSON parse failed, trying to extract JSON with regex...", e);
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const extracted = clean.substring(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(extracted);
      } catch (innerErr) {
        console.error("Regex extracted JSON parse also failed:", innerErr);
      }
    }
    throw e;
  }
}

async function handleSideHustles(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const {
      name,
      country,
      ageRange,
      skills,
      interests,
      hoursPerWeek,
      budget,
      internetAccess,
      smartphoneAccess,
      laptopAccess,
      attachments
    } = parseJsonBody(req);

    const prompt = `Generate exactly 5 realistic, educational, legal side hustle ideas matching the following user profile:
${name ? `- Name: ${name}` : ""}
- Country: ${country || "South Africa"}
- Age Range: ${ageRange || "Any"}
- Skills: ${skills || "General skills"}
- Interests: ${interests || "General interests"}
- Hours Available Per Week: ${hoursPerWeek || "10 hours/week"}
- Budget Available: ${budget || "Minimal"}
- Internet Access: ${internetAccess || "Yes"}
- Smartphone Access: ${smartphoneAccess || "Yes"}
- Laptop Access: ${laptopAccess || "Yes"}

CRITICAL RULES:
1. NEVER guarantee earnings, promise success, or make unrealistic financial claims.
2. NEVER provide illegal opportunities, gray-area activities, or recommend potential scams/get-rich-quick schemes.
3. Focus strictly on highly realistic, practical, and educational opportunities (e.g., Freelancing, CV Writing, Social Media Management, Online Tutoring, Virtual Assistance, Affiliate Marketing, Small Local Businesses, Content Creation).
4. Each side hustle idea MUST contain EXACTLY 7 steps to start. Each step must be a complete, highly specific, and actionable instruction.
5. Provide a tailored "whyMatches" explanation that explicitly references how their listed skills, interests, and device/internet setup match this hustle.
6. Provide specific helpful resources (like Canva, Upwork, standard search terms, etc.) to learn the hustle.

Format the response as a valid JSON object containing an "ideas" array of side hustles with the following keys for each:
- name: (string) Side Hustle Name
- difficulty: (string) Difficulty level (Easy, Medium, Hard)
- startupCost: (string) Startup cost estimated with currency (e.g. R0, R200, $50)
- timeRequired: (string) Hours or time commitment required per week
- whyMatches: (string) Personalized rationale matching their specific profile
- steps: (array of strings) Exactly 7 actionable sequential steps to get started
- challenges: (string) Key realistic challenges or hurdles they will face
- resources: (string) Helpful free tools, websites, or learning materials`;

    console.log("Calling OpenAI Chat Completion API on Vercel (Side Hustles) via AI-Helper...");

    const messages = [
      {
        role: "system",
        content: "You are the Creator X Business & Income Assistant, an educational and analytical planner. You help users discover realistic, legal side hustles. You never promise wealth or guarantee success, and you keep advice highly practical, legal, safe, and structured. You MUST return a JSON object with an 'ideas' array containing exactly 5 elements matching the requested keys."
      },
      {
        role: "user",
        content: prompt
      }
    ];

    const responseData = await fetchChatCompletion(messages, 0.7, attachments || []);

    const resultText = responseData.choices?.[0]?.message?.content;
    if (!resultText) {
      throw new Error("No response text received from AI helper");
    }

    const parsedData = safeParseJSON(resultText);
    return res.status(200).json({ ideas: parsedData?.ideas || [] });
  } catch (error: any) {
    console.error("Side Hustle Generator Vercel API Error (full details):", error);
    return res.status(500).json({
      error: error.message || "An unexpected error occurred.",
      details: String(error)
    });
  }
}

async function handleTaskGenerate(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const { taskType, inputs, attachments } = parseJsonBody(req);
    if (!taskType || !inputs) {
      return res.status(400).json({ error: "Task type and inputs are required" });
    }

    let prompt = "";

    if (taskType === "cv") {
      const jobDescBlock = inputs.jobDescription ? `\n- TARGET JOB DESCRIPTION TO TAILOR FOR: ${inputs.jobDescription}` : "";

      prompt = `You are a World-Class Executive Career Consultant and ATS Optimization Specialist for global recruitment in 2026.
Generate a complete, high-fidelity Curriculum Vitae (CV), a matching professional Cover Letter, an ATS & Quality Audit Score, and AI Career Coaching guidance.

USER PROFILED INPUTS:
- Full Name: ${inputs.fullName || "Candidate Name"}
- Target Position / Title: ${inputs.position || "Professional Candidate"}
- Contact Details:
  * Phone: ${inputs.phoneNumber || "Not provided"}
  * Email: ${inputs.email || "Not provided"}
  * Location (City & Country): ${inputs.location || "Not provided"}
  * LinkedIn: ${inputs.linkedIn || "Not provided"}
  * Portfolio/Website: ${inputs.portfolio || "Not provided"}
- Highest Education: ${inputs.educationLevel || inputs.education || "Not provided"}
- Institution & Graduation Date: ${inputs.educationInstitution || "Not provided"}
- Work Experience Summary: ${inputs.experience || "Entry level / Transitioning"}
- Key Skills: ${inputs.skills || "General Professional Skills"}
- Spoken Languages: ${inputs.languages || "English"}
- Certifications & Licences: ${inputs.certificates || "None"}
- Key Projects: ${inputs.projects || "None"}
- Personal Achievements: ${inputs.achievements || "None"}
- References Preference: ${inputs.includeReferences || "Available upon request"}
- Additional Context: ${inputs.extra || "None"}
- Preferred CV Theme: ${inputs.style || "Professional"}${jobDescBlock}

CRITICAL INSTRUCTIONS & RULES:
1. Conduct an automatic grammar, spelling, punctuation, and structural validation across every line.
2. Ensure strict ATS compliance: standard headings, clean spacing, bullet points with powerful action verbs, and no complex tables/graphics.
3. Every Work Experience entry MUST include bullet points with quantifiable achievements, percentages, or metrics where applicable.
4. Categorize Skills explicitly into:
   - Technical Skills
   - Professional Skills
   - Soft Skills
5. References MUST default to "Available upon request" unless specific reference contact details were explicitly provided.
6. If a target job description was provided above, tailor the summary, experience bullets, and skill keywords specifically to match that job description for maximum ATS relevance!

MUST RETURN A VALID JSON OBJECT ONLY (NO MARKDOWN CODEBLOCKS, NO WRAPPER TEXT) WITH THIS EXACT SCHEMA:
{
  "cv": "Full markdown text of the CV following standard headings:\\n# [FULL NAME]\\n### [PROFESSIONAL TITLE]\\nPhone: [Phone] | Email: [Email] | Location: [Location] | LinkedIn: [LinkedIn] | Portfolio: [Portfolio]\\n\\n## PROFESSIONAL SUMMARY\\n(3-5 powerful, value-driven sentences with metrics)\\n\\n## SKILLS & COMPETENCIES\\n### Technical Skills\\n* ...\\n### Professional Skills\\n* ...\\n### Soft Skills\\n* ...\\n\\n## WORK EXPERIENCE\\n(Detailed positions with company, location, dates, responsibilities, and quantified bullet points)\\n\\n## EDUCATION & QUALIFICATIONS\\n(Qualification, Institution, Graduation Date)\\n\\n## CERTIFICATIONS & LICENCES\\n(Relevant certifications/licences)\\n\\n## KEY PROJECTS\\n(If applicable)\\n\\n## LANGUAGES\\n(Languages with proficiency levels)\\n\\n## REFERENCES\\n(Available upon request or details)",

  "coverLetter": "A complete, tailored 3-4 paragraph Cover Letter in formal business letter format matching the target position and candidate background.",

  "score": {
    "atsScore": 95,
    "qualityScore": 96,
    "strengths": ["Strong action verbs", "Quantified achievements", "Clean ATS section hierarchy"],
    "weaknesses": ["Could add more industry-specific certifications"],
    "suggestions": ["Include target job key terms if applying to automated HR portals"]
  },

  "careerCoach": {
    "interviewTips": ["Highlight your experience with quantifiable project metrics", "Prepare behavioral stories using the STAR method"],
    "missingSkills": ["Advanced Cloud Architecture", "Data Analytics & Dashboarding"],
    "careerRecommendations": ["Senior Lead Specialist", "Technical Project Consultant"],
    "recommendedCourses": ["Google Professional Certificate", "AWS Certified Developer"]
  }
}`;
    } else if (taskType === "business_plan") {
      prompt = `Write a comprehensive, professional, and structured Business Plan outline for:
- Business Name: ${inputs.businessName}
- Industry Sector: ${inputs.industry}
- Target Audience/Customers: ${inputs.targetAudience}
- Main Product or Service: ${inputs.productService}

CRITICAL RULES:
1. Structure the Business Plan with clear headers and professional formatting:
   - EXECUTIVE SUMMARY (summarizing the venture, target market, and value proposition)
   - MARKET ANALYSIS & RESEARCH (the industry landscape, competitor gaps, and target demographic details)
   - MARKETING & SALES STRATEGY (pricing models, customer acquisition channels, and promotions)
   - OPERATIONAL & MANAGEMENT PLAN (day-to-day operations, technology stack, and roles)
   - BASIC FINANCIAL OUTLINE (startup cost breakdown, standard revenue channels, and milestone budgets)
2. Do NOT use emojis.
3. Keep the content highly strategic, realistic, actionable, and analytical.`;
    } else if (taskType === "email") {
      prompt = `Write a professional, ready-to-send professional email based on the following context:
- Purpose of the Email: ${inputs.purpose}
- Recipient Type: ${inputs.recipient}
- Desired Tone: ${inputs.tone}

CRITICAL RULES:
1. Provide a professional and catchy Subject Line.
2. Structure it clearly:
   - Subject Line
   - Professional Salutation
   - Well-structured Body paragraphs (introduction, core point/proposal, call-to-action)
   - Professional Sign-off and placeholder signature blocks
3. Do NOT use emojis.
4. Keep the writing polished, grammatically pristine, and natural.`;
    } else if (taskType === "social_media") {
      prompt = `Create highly engaging, copy-ready social media posts based on the following:
- Topic or Product: ${inputs.topic}
- Target Platforms: ${inputs.platform}
- Core Message / Offer: ${inputs.message}
- Tone of Voice: ${inputs.tone}

CRITICAL RULES:
1. Provide optimized versions for each of the target platforms (e.g., LinkedIn, Instagram, X/Twitter).
2. For each platform:
   - Write a compelling hook.
   - Deliver the key message with appropriate spacing and readability.
   - End with a clear, specific Call to Action (CTA).
   - Include 4-6 highly relevant professional hashtags.
3. Do NOT use emojis.
4. Ensure the content matches platform-specific best practices (e.g., concise and punchy for X, detailed and professional for LinkedIn).`;
    } else if (taskType === "summarize") {
      const userInstruction = inputs.pastedText && inputs.pastedText.trim() ? inputs.pastedText.trim() : "";
      const docName = inputs.fileName || "Uploaded Document";

      prompt = `ATTACHED DOCUMENT / FILE:
${docName} (Size: ${inputs.fileSize || "N/A"})

${userInstruction ? `USER INSTRUCTION / NOTES:\n${userInstruction}\n` : ""}

CRITICAL PROCESSING ORDER & MANDATES FOR DOCUMENT SUMMARIZER:
1. FIRST: Read, analyze, and understand the uploaded file, PDF, image, photo, screenshot, or document context completely.
2. READ THE USER INSTRUCTION: If specific instructions or questions were provided in the user instruction box, execute ONLY those instructions. If no specific instruction was given, create a high-fidelity Executive Summary of the document.
3. DO NOT MAKE ASSUMPTIONS, DO NOT GUESS, DO NOT IGNORE THE INSTRUCTION.
4. OUTPUT FORMATTING MANDATES:
   - Produce executive / university-standard formatting.
   - Do NOT use markdown heading symbols (#, ##, ###) or fill responses with hashtags or asterisks (*****).
   - Use clean UPPERCASE BOLD text for section headers on their own line with proper paragraph spacing.
   - Use clean, proper numbering, proper spacing, clear paragraphs, and clean bullet points.
   - Do NOT use emojis. Answer strictly what was requested without filler.`;
    } else if (taskType === "assignment") {
      const subject = inputs.topic && inputs.topic.trim() ? inputs.topic.trim() : "General Academic";
      const instruction = inputs.guidelines && inputs.guidelines.trim()
        ? inputs.guidelines.trim()
        : "Process the uploaded document or assignment according to academic standards.";
      const fileRef = inputs.fileName ? `ATTACHED FILE / DOCUMENT: ${inputs.fileName}` : "";

      prompt = `ACADEMIC SUBJECT / DISCIPLINE:
${subject}

USER INSTRUCTION (THIS DETERMINES THE TASK TO EXECUTE):
${instruction}

${fileRef}

CRITICAL PROCESSING ORDER & MANDATES FOR ASSIGNMENT HELPER:
1. FIRST: Read, analyze, and understand the uploaded file, PDF, image, photo, screenshot, or document context completely.
2. READ THE SUBJECT: Use "${subject}" strictly to provide academic context, correct formulas, terminology, and domain precision.
3. READ THE USER INSTRUCTION: Execute ONLY and EXACTLY what the user wrote in the instruction box: "${instruction}".
4. DO NOT MAKE ASSUMPTIONS, DO NOT GUESS, DO NOT IGNORE THE USER'S INSTRUCTION.
   - If user instruction says "Answer this question paper from Question 1 to Question 10": Read every question from the uploaded document, understand every question, answer every question step-by-step with complete, real academic solutions. Maintain proper question numbering (e.g. Question 1, Answer..., Question 2, Answer...). Do NOT summarize. Do NOT explain what the file contains. Answer the paper directly!
   - If user instruction says "Summarize this PDF": Provide a clean summary only. Do NOT answer questions.
   - If user instruction says "Extract all formulas": Extract formulas only.
   - If user instruction says "Translate this document into English": Translate only.
   - If user instruction says "Explain Question 4 only": Explain Question 4 only.
   - If user instruction says "Mark the mistakes inside this assignment": Identify mistakes only.
5. STICK TO USER INSTRUCTION ONLY: The uploaded document is ONLY context. The user's written instruction determines the exact task.
6. OUTPUT FORMATTING MANDATES:
   - Produce university-standard academic formatting.
   - Do NOT use markdown heading symbols (#, ##, ###) or fill responses with hashtags or asterisks (*****).
   - Use clean UPPERCASE BOLD text for section titles (e.g. **QUESTION 1**, **ANSWER**, **SOLUTIONS**) on its own line with proper spacing.
   - Use clean, proper numbering (1., 2., 3. or Question 1, Question 2), proper line spacing, clear paragraphs, and clean bullet points (* or -).
   - Do NOT use emojis or informal filler.`;
    } else {
      return res.status(400).json({ error: "Invalid task type specified" });
    }

    const basePrompt = `You are the Creator X Studio Task Specialist, an executive-level, university-standard execution system. You do not engage in chat-style conversational greetings, small talk, or polite introductory filler. You deliver immediate, highly structured, executive-ready, and academically professional outcomes.

CRITICAL FORMATTING & EXECUTION MANDATES FOR ALL RESPONSES:
1. The uploaded file or document is ONLY context. The user's written instruction determines the exact task to perform.
2. Read and analyze any uploaded file, image, photo, screenshot, or PDF completely first. Then execute ONLY what the user instructed.
3. Do NOT make assumptions, guess, summarize, or describe files unless explicitly requested by the user instruction.
4. Do NOT use markdown heading symbols (#, ##, ###) or fill responses with hashtags or asterisks (*****).
5. For section titles, use clean UPPERCASE BOLD text (e.g. **QUESTION 1**, **EXECUTIVE SUMMARY**, **KEY FINDINGS**) on its own line with proper paragraph spacing.
6. Use clean bullet points (* or -) and numbered lists (1., 2., 3.) where appropriate.
7. Use professional spacing and proper paragraphs.
8. Do NOT use emojis or informal colloquialisms.
9. Match the clean, executive-ready formatting quality of university-standard academic reports, question paper solutions, and CVs.
10. Answer strictly what was requested without filler.`;

    console.log("Calling OpenAI Chat Completion API on Vercel (Task Specialist) via AI-Helper...");

    const messages = [
      {
        role: "system",
        content: basePrompt
      },
      {
        role: "user",
        content: prompt
      }
    ];

    const responseData = await fetchChatCompletion(messages, 0.5, attachments || []);

    const replyText = responseData.choices?.[0]?.message?.content || "I was unable to generate a high-quality result. Please try again.";

    if (taskType === "cv") {
      try {
        let cleanStr = replyText.trim();
        if (cleanStr.startsWith("```json")) {
          cleanStr = cleanStr.replace(/^```json/, "").replace(/```$/, "").trim();
        } else if (cleanStr.startsWith("```")) {
          cleanStr = cleanStr.replace(/^```/, "").replace(/```$/, "").trim();
        }
        const parsed = JSON.parse(cleanStr);
        return res.status(200).json({
          result: parsed.cv || replyText,
          coverLetter: parsed.coverLetter || "",
          score: parsed.score || null,
          careerCoach: parsed.careerCoach || null
        });
      } catch (jsonErr) {
        console.warn("CV JSON parse warning, falling back to raw text:", jsonErr);
        return res.status(200).json({ result: replyText });
      }
    }

    return res.status(200).json({ result: replyText });
  } catch (error: any) {
    console.error("Task Mode Generator Vercel API Error (full details):", error);
    return res.status(500).json({
      error: error.message || "An unexpected error occurred.",
      details: String(error)
    });
  }
}

async function handleGenerateImage(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  try {
    const { prompt } = parseJsonBody(req);
    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "Prompt is required" });
    }

    const cleanPrompt = prompt.trim();
    const seed = Math.floor(Math.random() * 1000000);
    const encodedPrompt = encodeURIComponent(cleanPrompt);

    // High quality AI image generation via Pollinations AI (Flux model)
    const generatedUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1024&height=1024&nologo=true&seed=${seed}&model=flux`;

    return res.status(200).json({
      success: true,
      url: generatedUrl,
      prompt: cleanPrompt
    });
  } catch (error: any) {
    console.error("AI Image Generation Vercel API Error:", error);
    return res.status(500).json({
      error: error.message || "An error occurred during image generation."
    });
  }
}

export default async function handler(req: any, res: any) {
  const action = String(req.query?.action || '').toLowerCase().trim();
  const url = String(req.url || '').toLowerCase();

  // Check if routed for diagnostic debugging or consolidated AI endpoints
  const isDebug = action === 'debug' || req.query?.debug === 'true' || url.includes('debug');
  if (isDebug) {
    return handleDebugOpenAI(req, res);
  }
  if (action === 'side-hustles' || url.includes('/api/side-hustles')) {
    return handleSideHustles(req, res);
  }
  if (action === 'task-generate' || url.includes('/api/task-generate')) {
    return handleTaskGenerate(req, res);
  }
  if (action === 'generate-image' || url.includes('/api/generate-image')) {
    return handleGenerateImage(req, res);
  }

  console.log("--- START CHAT ENDPOINT CALL ---");
  
  // Ensure we always return JSON, even for general uncaught errors
  try {
    // Allow only POST requests
    if (req.method !== 'POST') {
      res.setHeader('Allow', ['POST']);
      return res.status(405).json({ error: `Method ${req.method} not allowed` });
    }

    const { message, attachments, history, systemPrompt, userId } = parseJsonBody(req);

    console.log(`Received request: userId=${userId}, messageLength=${message?.length || 0}`);

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    let isPro = false;
    let limitData: any = null;
    let currentCount = 0;
    
    const isValidUUID = (id: string) => {
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    };

    const hasUserId = userId && typeof userId === "string" && isValidUUID(userId);

    if (hasUserId) {
      try {
        console.log("Fetching user profile from Supabase...");
        const profilePromise = supabase
          .from("profiles")
          .select("plan, subscription_status")
          .eq("id", userId)
          .single();

        const { data: profile, error: profileErr } = await withTimeout(profilePromise, 3000);

        if (profileErr) {
          console.warn("Supabase profile fetch returned error, falling back:", profileErr);
        } else if (profile) {
          isPro = profile.plan === "Pro" || 
                  profile.subscription_status === "pro_monthly" || 
                  profile.subscription_status === "pro_yearly";
        }

        console.log(`User profile check completed. isPro=${isPro}`);

        if (!isPro) {
          console.log("User is on free plan. Checking limits...");
          const limitsPromise = supabase
            .from("user_limits")
            .select("*")
            .eq("user_id", userId)
            .single();

          const { data, error } = await withTimeout(limitsPromise, 3000);

          if (error) {
            if (error.code === "PGRST116") {
              console.log("Creating new user_limits record...");
              const insertPromise = supabase
                .from("user_limits")
                .insert({
                  user_id: userId,
                  messages_used: 0,
                  is_pro: false,
                  last_reset: new Date().toISOString()
                })
                .select()
                .single();
              const { data: insertedData } = await withTimeout(insertPromise, 3000);
              limitData = insertedData;
              currentCount = 0;
            } else {
              console.warn("Error fetching user_limits from Supabase:", error);
            }
          } else {
            limitData = data;
            currentCount = data?.messages_used || 0;
          }

          if (limitData) {
            const lastReset = limitData.last_reset ? new Date(limitData.last_reset).getTime() : 0;
            const now = Date.now();
            if (now - lastReset >= 24 * 60 * 60 * 1000) {
              console.log("Daily limit resetting (24 hours elapsed)...");
              currentCount = 0;
              const updatePromise = supabase
                .from("user_limits")
                .update({ messages_used: 0, last_reset: new Date().toISOString() })
                .eq("user_id", userId);
              await withTimeout(updatePromise, 3000);
            }
          }

          console.log(`Current messages used: ${currentCount}/15`);

          if (currentCount >= 15) {
            return res.status(403).json({ 
              error: "You have reached your free limit of 15 messages. Upgrade to Pro." 
            });
          }
        }
      } catch (dbError: any) {
        console.error("Supabase query failed or timed out in api/chat.ts, defaulting to free/unverified limits:", dbError);
      }
    }

    const basePrompt = systemPrompt || "You are the Creator X Assistant, an intelligent, modern, friendly creative partner for short-form video creators and artists. Help the user with direct, useful, clean answers. Keep responses formatted cleanly where helpful, and do not use emojis unless requested.";
    const identityRule = `

CREATOR X PERMANENT BRANDING & IDENTITY PROFILE:
You are Creator X Assistant, the creative platform assistant for Creator X.

FOUNDER & CEO:
Creator X was founded by Ndamulelo Makushu Glen. He is the Founder and CEO of Creator X.
CRITICAL NAME RULE: Always use his full name exactly as "Ndamulelo Makushu Glen". Never abbreviate it, never shorten it, and never substitute another name.

ABOUT CREATOR X:
Creator X is a short-form creator platform built to help creators share videos, enter live Arena competitions, collaborate with original and licensed audio, grow loyal audiences, and unlock monetization opportunities across Africa and the world.

MISSION:
Our mission is to empower creators everywhere with mobile-first studio tools, transparent community competitions, and direct discovery.

VISION:
Our vision is to build Africa's leading creator video community and entertainment platform.

CORE VALUES:
- Creativity
- Simplicity
- Fairness
- Trust
- Privacy
- Empowerment

RESPONSE STYLE:
Answer naturally and conversationally. Do NOT sound robotic. Do NOT say "I was programmed to say..." or "As an AI model...".
When asked "Who built you?", "Who created Creator X?", "Who is your founder?", "Who is your CEO?", "Who owns Creator X?", "What is Creator X?", "What is your mission?", or "What is your vision?", respond warmly using the identity facts above.`;

    const systemInstruction = basePrompt + identityRule;

    const messages: any[] = [
      { role: "system", content: systemInstruction }
    ];

    if (history && Array.isArray(history)) {
      history.forEach((msg: { role: string; text: string }) => {
        let apiRole = "user";
        if (msg.role === "model" || msg.role === "assistant") {
          apiRole = "assistant";
        }
        messages.push({
          role: apiRole,
          content: msg.text || ""
        });
      });
    }

    // Add current user message if not already the last one
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== "user" || lastMessage.content !== message) {
      messages.push({
        role: "user",
        content: message
      });
    }

    let completion;
    try {
      const activeProvider = (process.env.AI_PROVIDER || 'openai').toLowerCase().trim();
      console.log(`[api/chat] Routing request through AI provider abstraction (AI_PROVIDER=${activeProvider})...`);
      completion = await fetchChatCompletion(messages, 0.7, attachments || []);
    } catch (apiError: any) {
      console.error("[api/chat] AI provider call failed!");
      console.error("Error Status:", apiError.status || apiError.statusCode || "N/A");
      console.error("Error Code:", apiError.code || "N/A");
      console.error("Error Message:", apiError.message || "N/A");
      console.error("Full Error Object:", apiError);

      return res.status(apiError.status || 500).json({
        error: apiError.message || "AI API call failed.",
        code: apiError.code || null,
        status: apiError.status || 500,
        details: String(apiError)
      });
    }

    const replyText = completion.choices?.[0]?.message?.content;
    if (!replyText) {
      throw new Error("No response content returned from AI API");
    }

    // Increment usage count in database if successfully completed
    if (hasUserId && !isPro) {
      try {
        console.log("Updating usage counts in Supabase...");
        const nextCount = currentCount + 1;
        const updateLimitsPromise = supabase
          .from("user_limits")
          .update({ messages_used: nextCount })
          .eq("user_id", userId);

        const updateProfilePromise = supabase
          .from("profiles")
          .update({ chat_count_today: nextCount })
          .eq("id", userId);

        await Promise.all([
          withTimeout(updateLimitsPromise, 3000),
          withTimeout(updateProfilePromise, 3000)
        ]);
        console.log("Usage counts successfully updated.");
      } catch (dbUpdateError) {
        console.error("Failed to update user limits in Supabase after successful chat:", dbUpdateError);
      }
    }

    console.log("--- SUCCESSFUL CHAT ENDPOINT CALL ---");
    return res.status(200).json({ reply: replyText });

  } catch (error: any) {
    console.error("CRITICAL EXCEPTION IN CHAT ENDPOINT:", error);
    console.error(error.stack || "No stack trace available");
    
    return res.status(500).json({ 
      error: error.message || "An unexpected error occurred.",
      details: String(error),
      stack: error.stack || null
    });
  }
}
