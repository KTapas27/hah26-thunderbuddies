import React, { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { injectIntl, intlShape } from 'react-intl';
import Paper from '@material-ui/core/Paper';
import Typography from '@material-ui/core/Typography';

import { getTaps, subscribe } from '../tapTracker';
import { buildGraph, minTaps, tokenize } from '../tapEstimate';
import './DemoCounter.css';

export function DemoCounter({ output, boards, intl }) {
  const [{ taps, startBoardId }, setTaps] = useState(getTaps());
  useEffect(() => subscribe(setTaps), []);

  const graph = useMemo(() => buildGraph(boards, intl), [boards, intl]);
  const tokens = useMemo(
    () => tokenize(output.map(({ label }) => label || '').join(' ')),
    [output]
  );
  const baseline = useMemo(
    () => (startBoardId ? minTaps(tokens, startBoardId, graph) : 0),
    [tokens, startBoardId, graph]
  );

  // After a reload the output can outlive the tap count; show nothing rather
  // than a flattering number.
  const known = taps > 0 && taps >= output.length && baseline > 0;
  const saved = known ? Math.round((1 - taps / baseline) * 100) : null;

  const stat = (value, label, className) => (
    <div className="DemoCounter__stat">
      <Typography className={className} variant="h5" component="div">
        {value}
      </Typography>
      <Typography variant="caption">{label}</Typography>
    </div>
  );

  return (
    <Paper className="DemoCounter" elevation={4} aria-live="off">
      {stat(taps, 'taps used')}
      {stat(known ? baseline : '–', 'without AI (est.)')}
      {stat(known ? `${saved}%` : '–', 'saved', 'DemoCounter__saved')}
    </Paper>
  );
}

DemoCounter.propTypes = {
  intl: intlShape.isRequired,
  output: PropTypes.arrayOf(PropTypes.object).isRequired,
  boards: PropTypes.arrayOf(PropTypes.object).isRequired
};

const mapStateToProps = ({ board }) => ({
  output: board.output,
  boards: board.boards
});

export default connect(mapStateToProps)(injectIntl(DemoCounter));
