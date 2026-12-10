const {matchVoice} = require('../src/renderer/voice-match');
const {CatBrain} = require('../src/renderer/cat-brain');
test('matches repeated patterns and rejects ambiguous or unrelated words',()=>{
  const pattern=Array(12).fill([1,0]);
  const other=Array(12).fill([0,1]);
  expect(matchVoice(pattern,{come:[pattern],eat:[other]})).toBe('come');
  expect(matchVoice(other,{come:[pattern]})).toBeNull();
  expect(matchVoice(pattern,{come:[pattern],eat:[pattern]})).toBeNull();
});
test('an alert affectionate cat approaches, a hungry cat keeps eating',()=>{
  const life={food:3,bladder:5,bond:85,genes:{affection:90,mischief:10}};
  const choice=hunger=>new CatBrain().decide({hunger,energy:85},life,false,false,false,0,{heard:'name'});
  expect(choice(10)).toBe('approach');
  expect(choice(99)).toBe('eat');
});
