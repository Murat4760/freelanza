import { createNavigationContainerRef } from '@react-navigation/native';
import type { BusinessTabParamList, FreelancerTabParamList } from '../types/navigation';

// Lets code outside the screen tree (push-notification taps) navigate. The
// root is either tab navigator depending on the role, so it's typed as both.
export type RootTabParamList = BusinessTabParamList & FreelancerTabParamList;

export const navigationRef = createNavigationContainerRef<RootTabParamList>();
