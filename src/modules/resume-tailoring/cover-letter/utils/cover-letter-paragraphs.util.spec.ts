import type { CoverLetterContent } from '../../interfaces/cover-letter.interface';
import {
  applyLetterEdit,
  countLetterWords,
  editedParagraphKeys,
} from './cover-letter-paragraphs.util';
import { readLetterVersion } from './letter-version.util';

const original: CoverLetterContent = {
  greeting: 'Dear team,',
  opening: 'One two three.',
  body: ['Four five.', 'Six.'],
  closing: 'Seven eight.',
  signoff: 'Best,',
  candidateName: 'Sam',
};

describe('cover letter paragraphs', () => {
  it('names edited paragraphs opening, body.N (1-based), closing', () => {
    const edited = applyLetterEdit(original, {
      opening: 'Changed.',
      body: ['Four five.', 'Changed too.', 'Added.'],
    });
    expect(editedParagraphKeys(original, edited)).toEqual([
      'opening',
      'body.2',
      'body.3',
    ]);
  });

  it('a removed body paragraph counts as edited', () => {
    expect(
      editedParagraphKeys(original, { ...original, body: ['Four five.'] }),
    ).toEqual(['body.2']);
  });

  it('nothing is edited when the original text is sent back', () => {
    expect(
      editedParagraphKeys(original, applyLetterEdit(original, { ...original })),
    ).toEqual([]);
  });

  it('counts words in opening, body and closing only', () => {
    expect(countLetterWords(original)).toBe(8);
  });
});

describe('readLetterVersion', () => {
  it('prefers the body, then reads If-Match forms', () => {
    expect(readLetterVersion(4, '"9"')).toBe(4);
    expect(readLetterVersion(undefined, '"3"')).toBe(3);
    expect(readLetterVersion(undefined, 'W/"7"')).toBe(7);
    expect(readLetterVersion(undefined, '2')).toBe(2);
  });

  it('is null without a whole positive number', () => {
    expect(readLetterVersion(undefined, undefined)).toBe(null);
    expect(readLetterVersion(undefined, '*')).toBe(null);
    expect(readLetterVersion(undefined, '"0"')).toBe(null);
  });
});
