import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import {
  BottomTabBarHeightCallbackContext,
  type BottomTabBarProps,
  type BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import { CommonActions, type NavigationState, type PartialState } from '@react-navigation/native';
import { getLabel } from '@react-navigation/elements';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import RollingNumber from '../components/RollingNumber';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import { useUnreadTotal } from '../lib/useUnreadTotal';
import { durations, easings, fadeTiming, springs } from '../motion';
import { colors, fontSizes, spacing } from '../theme';

// The app's bottom tab bar (T24), for both the business and the freelancer
// navigators. Same tabs, titles, icons and order as the options say; on top:
//   - a pill behind the active tab's icon that springs from tab to tab,
//   - the newly active icon hops once,
//   - a rolling-digit unread badge on the Messages tab.
// Every animation runs on the UI thread; JS only re-renders when navigation
// state or the unread total changes. Reduced motion: the pill fades to its new
// tab instead of sliding, the icon doesn't hop, the badge fades.

/** The route that carries the unread badge (same name in both navigators). */
const MESSAGES_ROUTE = 'MessagesTab';
const ROW_HEIGHT = 58;
const ICON_SIZE = 24;
const PILL_WIDTH = 60;
const PILL_HEIGHT = 32;
const PILL_TOP = 6;
/** The icon hop: this many px up, and this much bigger, at its peak. */
const HOP_PX = 4;
const HOP_SCALE = 0.12;
const BADGE_SIZE = 18;

type AnyState = NavigationState | PartialState<NavigationState>;

/** Key of the innermost focused screen, so the badge refreshes on every screen change. */
function focusedLeafKey(state: AnyState): string {
  let current: AnyState | undefined = state;
  let key = '';
  while (current && current.routes.length > 0) {
    const route: AnyState['routes'][number] = current.routes[current.index ?? 0];
    key = route.key ?? route.name;
    current = route.state as AnyState | undefined;
  }
  return key;
}

interface TabItemProps {
  options: BottomTabNavigationOptions;
  routeName: string;
  focused: boolean;
  badge: number;
  onPress: () => void;
  onLongPress: () => void;
}

function TabItem({ options, routeName, focused, badge, onPress, onLongPress }: TabItemProps) {
  const reduced = useReducedMotion();
  const hop = useSharedValue(0);
  const badgeIn = useSharedValue(badge > 0 ? 1 : 0);
  // The badge keeps its last number while it shrinks away at zero.
  const lastBadge = useRef(badge);
  if (badge > 0) lastBadge.current = badge;

  // Hop when this tab becomes the active one, not on mount.
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current && !reduced) {
      hop.value = withSequence(
        withTiming(1, { duration: durations.fast, easing: easings.enter }),
        withSpring(0, springs.pop)
      );
    }
    wasFocused.current = focused;
  }, [focused, reduced, hop]);

  useEffect(() => {
    const target = badge > 0 ? 1 : 0;
    badgeIn.value = reduced ? withTiming(target, fadeTiming) : withSpring(target, springs.pop);
  }, [badge, reduced, badgeIn]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -HOP_PX * hop.value }, { scale: 1 + HOP_SCALE * hop.value }],
  }));

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, badgeIn.value),
    transform: [{ scale: reduced ? 1 : Math.max(0, badgeIn.value) }],
  }));

  const color = focused
    ? (options.tabBarActiveTintColor ?? colors.primary)
    : (options.tabBarInactiveTintColor ?? colors.textMuted);
  const label = getLabel(
    {
      label: typeof options.tabBarLabel === 'string' ? options.tabBarLabel : undefined,
      title: options.title,
    },
    routeName
  );
  const a11yLabel =
    options.tabBarAccessibilityLabel ??
    (badge > 0 ? `${label}, ${t('conversations.unreadLabel', { count: badge })}` : label);

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={a11yLabel}
      testID={options.tabBarButtonTestID}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tab}
    >
      <Animated.View style={[styles.icon, iconStyle]}>
        {options.tabBarIcon?.({ focused, color, size: ICON_SIZE })}
        <Animated.View
          style={[styles.badge, badgeStyle]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <RollingNumber value={lastBadge.current} fontSize={11} color={colors.primaryText} />
        </Animated.View>
      </Animated.View>
      <Text style={[styles.label, { color }, focused && styles.labelFocused]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function AnimatedTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const { profile } = useAuth();
  const reduced = useReducedMotion();
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);
  const unread = useUnreadTotal(profile?.id ?? null, focusedLeafKey(state));

  // Width of the row, from layout (a JS state change on layout only, never per frame).
  const [rowWidth, setRowWidth] = useState(0);
  const tabWidth = rowWidth / state.routes.length;
  const pillX = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (tabWidth <= 0) return;
    const target = state.index * tabWidth + (tabWidth - PILL_WIDTH) / 2;
    if (!placed.current) {
      // First layout: put it in place, no slide from the edge.
      placed.current = true;
      pillX.value = target;
      pillOpacity.value = withTiming(1, fadeTiming);
    } else if (reduced) {
      pillX.value = target;
      pillOpacity.value = 0;
      pillOpacity.value = withTiming(1, fadeTiming);
    } else {
      pillX.value = withSpring(target, springs.ui);
    }
  }, [state.index, tabWidth, reduced, pillX, pillOpacity]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    transform: [{ translateX: pillX.value }],
  }));

  const handleRowLayout = useCallback((event: LayoutChangeEvent) => {
    setRowWidth(event.nativeEvent.layout.width);
  }, []);

  const handleBarLayout = useCallback(
    (event: LayoutChangeEvent) => {
      onHeightChange?.(event.nativeEvent.layout.height);
    },
    [onHeightChange]
  );

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
      onLayout={handleBarLayout}
    >
      <View accessibilityRole="tablist" style={styles.row} onLayout={handleRowLayout}>
        <Animated.View pointerEvents="none" style={[styles.pill, pillStyle]} />
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];

          // Same events as the stock tab bar, so screens' tabPress listeners keep working.
          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.dispatch({
                ...CommonActions.navigate(route.name, route.params),
                target: state.key,
              });
            }
          };
          const onLongPress = () => {
            navigation.emit({ type: 'tabLongPress', target: route.key });
          };

          return (
            <TabItem
              key={route.key}
              options={options}
              routeName={route.name}
              focused={focused}
              badge={route.name === MESSAGES_ROUTE ? unread : 0}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

/** For `tabBar={renderAnimatedTabBar}` on a bottom tab navigator. */
export function renderAnimatedTabBar(props: BottomTabBarProps) {
  return <AnimatedTabBar {...props} />;
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    height: ROW_HEIGHT,
  },
  pill: {
    position: 'absolute',
    top: PILL_TOP,
    left: 0,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    // The accent at ~14% alpha: a tint, not a second button colour.
    backgroundColor: `${colors.primary}24`,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: PILL_TOP + (PILL_HEIGHT - ICON_SIZE) / 2,
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -6,
    left: ICON_SIZE - 8,
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginTop: spacing.xs + 2,
    fontSize: fontSizes.sm - 2,
    fontWeight: '500',
  },
  labelFocused: { fontWeight: '700' },
});
