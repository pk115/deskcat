const { choices, sendChat } = require('../src/main/chat-providers');
const { companionPrompt } = require('../src/main/companion');
test.each(choices)('routes chat for $label', async ({id,env}) => {
  const request = jest.fn(async () => ({
    ok:true, json:async () => id === 'ollama' ? {message:{content:'เหมียว'}} : {choices:[{message:{content:'เหมียว'}}]},
  }));
  const messages = [
    {role:'system', content:companionPrompt('listen', {name:'มะลิ'})},
    {role:'user', content:'วันนี้ขอระบายหน่อย'},
  ];
  expect(await sendChat(id,'test-model',messages,'fixture-only',request)).toBe('เหมียว');
  const [url, options] = request.mock.calls[0];
  expect(new URL(url).protocol).toBe(env ? 'https:' : 'http:');
  expect(options.headers.Authorization).toBe(env ? 'Bearer fixture-only' : undefined);
  expect(JSON.parse(options.body).messages).toEqual(messages);
});
test('rejects unknown services before sending', async () => {
  const request=jest.fn();
  await expect(sendChat('unknown','model',[],'',request)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
