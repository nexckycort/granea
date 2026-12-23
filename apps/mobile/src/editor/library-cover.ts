import {makeMutable} from 'react-native-reanimated';

/**
 * Whether the editor fully hides the library. On Android the library stays attached behind the editor so
 * its canvases survive the transition, and this keeps it from being drawn under every edited frame. It is
 * a shared value because neither screen should render again when the transition ends.
 */
export const libraryCovered=makeMutable(false);
