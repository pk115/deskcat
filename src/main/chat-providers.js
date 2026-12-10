const providers = {
  ollama: ['Ollama', 'http://127.0.0.1:11434/api/chat'],
  lmstudio: ['LM Studio', 'http://127.0.0.1:1234/v1/chat/completions'],
  llamacpp: ['llama.cpp / vLLM', 'http://127.0.0.1:8080/v1/chat/completions'],
  openai: ['OpenAI', 'https://api.openai.com/v1/chat/completions', 'OPENAI_API_KEY'],
  openrouter: ['OpenRouter', 'https://openrouter.ai/api/v1/chat/completions', 'OPENROUTER_API_KEY'],
  gemini: ['Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'GEMINI_API_KEY'],
  groq: ['Groq', 'https://api.groq.com/openai/v1/chat/completions', 'GROQ_API_KEY'],
  deepseek: ['DeepSeek', 'https://api.deepseek.com/v1/chat/completions', 'DEEPSEEK_API_KEY'],
  mistral: ['Mistral', 'https://api.mistral.ai/v1/chat/completions', 'MISTRAL_API_KEY'],
};
const choices = Object.entries(providers).map(([id, [label,,env]]) => ({ id, label, env }));

async function sendChat(id, model, messages, key = '', request = fetch) {
  if (!Object.hasOwn(providers, id)) throw new Error('ไม่รู้จักผู้ให้บริการ');
  const [label, url, env] = providers[id];
  const headers = { 'Content-Type': 'application/json' };
  if (env) {
    const token = key.trim() || process.env[env];
    if (!token) throw new Error('กรอก API key ของ ' + label + ' หรือตั้งค่า ' + env);
    headers.Authorization = 'Bearer ' + token;
  }
  const response = await request(url, {
    method: 'POST', redirect: 'error', headers, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({ model, messages, stream: false }),
  });
  if (!response.ok) throw new Error(label + ' ตอบกลับด้วยสถานะ ' + response.status);
  const body = await response.json();
  const answer = id === 'ollama' ? body.message?.content : body.choices?.[0]?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) throw new Error(label + ' ไม่ได้ส่งข้อความตอบกลับ');
  return answer;
}
module.exports = { choices, sendChat };
