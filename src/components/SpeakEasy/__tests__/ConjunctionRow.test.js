import React from 'react';
import { mount } from 'enzyme';
import ConjunctionRow from '../ConjunctionRow';

jest.mock('react-scannable', () => ({
  Scannable: ({ children }) => children
}));

it('lists the conjunctions and sends a tap like a board tile', () => {
  const onTileClick = jest.fn();
  const wrapper = mount(<ConjunctionRow onTileClick={onTileClick} />);
  expect(wrapper.find('button').map((b) => b.text())).toEqual([
    'and',
    'or',
    'but',
    'because',
    'so',
    'if',
    'when',
    'before',
    'after',
    'until'
  ]);
  wrapper.find('button').first().simulate('click');
  expect(onTileClick).toHaveBeenCalledWith({
    id: expect.any(String),
    label: 'and',
    image: '/symbols/arasaac/ampersand.png',
    backgroundColor: 'rgb(255, 255, 255)'
  });
});
