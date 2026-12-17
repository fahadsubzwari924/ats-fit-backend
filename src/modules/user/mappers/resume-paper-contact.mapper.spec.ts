import { ResumeContactLinkLabel } from '../enums/resume-paper.enum';
import { toContactUrl, toPaperContact } from './resume-paper-contact.mapper';

describe('toPaperContact', () => {
  it('returns phone and the links the resume has, in a fixed order', () => {
    expect(
      toPaperContact(
        {
          name: ' Ada ',
          email: 'ada@example.com',
          phone: '+44 20 1234 5678',
          location: 'London',
          github: 'github.com/ada',
          linkedin: 'https://linkedin.com/in/ada',
          portfolio: '  ',
        },
        'Engineer',
      ),
    ).toEqual({
      name: 'Ada',
      title: 'Engineer',
      email: 'ada@example.com',
      phone: '+44 20 1234 5678',
      location: 'London',
      links: [
        {
          label: ResumeContactLinkLabel.LINKEDIN,
          url: 'https://linkedin.com/in/ada',
        },
        { label: ResumeContactLinkLabel.GITHUB, url: 'https://github.com/ada' },
      ],
    });
  });

  it('empty contact info gives nulls and no links', () => {
    expect(toPaperContact(undefined, undefined)).toEqual({
      name: null,
      title: null,
      email: null,
      phone: null,
      location: null,
      links: [],
    });
  });
});

describe('toContactUrl', () => {
  it.each([
    ['ada.dev', 'https://ada.dev'],
    ['http://ada.dev', 'http://ada.dev'],
    ['ada.dev:8080/work', 'https://ada.dev:8080/work'],
    ['javascript:alert(1)', null],
    ['mailto:ada@example.com', null],
    ['', null],
  ])('%s -> %s', (input, expected) => {
    expect(toContactUrl(input)).toBe(expected);
  });
});
