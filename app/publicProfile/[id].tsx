import ConfirmModal from "@/components/modal/ConfirmModal";
import SingleProduct from "@/components/SingleProduct";
import StoreProductSearch, {
  useStoreProductSearch,
} from "@/components/StoreProductSearch";
import { showAppAlert } from "@/context/AppAlertContext";
import { useUser } from "@/context/UserContext";
import { ApiError } from "@/lib/api";
import {
  blockUser,
  fetchPublicProfile,
  fetchPublicProfileProducts,
} from "@/lib/catalogApi";
import { findOrCreateChatRoom } from "@/lib/chat";
import { promptLoginRequired } from "@/lib/guestAuth";
import { accountTypeLabel } from "@/lib/accountType";
import { isProductListingAccount } from "@/lib/moqRules";
import { styles as sharedStyles } from "@/styles/profile";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

type Profile = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  store_name: string;
  store_type: string;
  district: string | null;
  upazila: string | null;
  address: string | null;
};

type StoreProduct = {
  id: string;
  name: string;
  price: number | string;
  moq: number;
  productImg: string | null;
};

function mapStoreProduct(item: any): StoreProduct {
  const mainImage = item.product_images?.find(
    (img: { is_main: boolean }) => img.is_main === true
  );
  return {
    id: item.id,
    name: item.name,
    price: item.price,
    moq: item.moq ?? 0,
    productImg:
      item.productImg ??
      mainImage?.image_url ??
      item.product_images?.[0]?.image_url ??
      null,
  };
}

const PublicProfile = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const { user } = useUser();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const [menuVisible, setMenuVisible] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);

  const { query, setQuery, filtered: filteredProducts } =
    useStoreProductSearch(products);

  const handleBlockUser = () => {
    setMenuVisible(false);
    if (!user) {
      promptLoginRequired(
        "ইউজার ব্লক করতে সাইন ইন করুন।",
        `/publicProfile/${id}`
      );
      return;
    }
    setShowBlockModal(true);
  };

  const handleReportUser = () => {
    setMenuVisible(false);
    if (!user) {
      promptLoginRequired(
        "রিপোর্ট করতে সাইন ইন করুন।",
        `/publicProfile/${id}`
      );
      return;
    }
    router.push({
      pathname: "/report/[id]",
      params: { id: id as string, type: "profile" },
    });
  };

  const [openingChat, setOpeningChat] = useState(false);

  const handleMessage = async () => {
    if (!profile || openingChat) return;
    if (!user) {
      promptLoginRequired("মেসেজ পাঠাতে সাইন ইন করুন।", `/publicProfile/${id}`);
      return;
    }
    setOpeningChat(true);
    const result = await findOrCreateChatRoom(profile.id);
    setOpeningChat(false);
    if ("error" in result) {
      showAppAlert("সমস্যা", result.error);
      return;
    }
    router.push({
      pathname: "/messages/[id]",
      params: {
        id: result.roomId,
        otherPartyName: profile.store_name || profile.full_name,
        otherPartyAvatar: profile.avatar_url ?? "",
      },
    });
  };

  const loadProducts = useCallback(async (sellerId: string) => {
    try {
      const data = await fetchPublicProfileProducts(sellerId);
      setProducts((data ?? []).map(mapStoreProduct));
    } catch (error) {
      if (__DEV__) console.log("PRODUCT ERROR:", error);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const data = await fetchPublicProfile(String(id));
      if (!data) {
        setLoading(false);
        return;
      }

      setProfile(data);
      if (isProductListingAccount(data?.store_type)) {
        await loadProducts(data.id);
      }
    } catch (error) {
      if (__DEV__) console.log("PROFILE ERROR:", error);
    } finally {
      setLoading(false);
    }
  }, [id, loadProducts]);

  useEffect(() => {
    if (id) loadProfile();
  }, [id, loadProfile]);

  const locationLine = useMemo(() => {
    if (!profile) return null;
    const parts = [profile.upazila, profile.district].filter(Boolean);
    return parts.length ? parts.join(", ") : null;
  }, [profile]);

  const listHeader = useMemo(() => {
    if (!profile) return undefined;

    const listsProducts = isProductListingAccount(profile.store_type);
    // General users have no store: show their name, not store wording.
    const displayName = listsProducts
      ? profile.store_name || "Store"
      : profile.full_name || profile.store_name || "User";

    return (
      <View>
        {/* Compact store identity */}
        <View style={s.storeHeader}>
          <Image
            source={
              profile.avatar_url
                ? { uri: profile.avatar_url }
                : require("@/assets/images/store1.jpg")
            }
            style={s.avatar}
          />
          <View style={s.storeMeta}>
            <Text style={s.storeName} numberOfLines={2}>
              {displayName}
            </Text>
            {!listsProducts ? (
              <Text style={s.location}>
                {accountTypeLabel(profile.store_type)}
              </Text>
            ) : null}
            {listsProducts && locationLine ? (
              <Text style={s.location} numberOfLines={1}>
                {locationLine}
              </Text>
            ) : null}
          </View>
        </View>

        {listsProducts && user?.id !== profile.id ? (
          <Pressable
            style={[s.messageButton, openingChat && s.messageButtonBusy]}
            onPress={() => void handleMessage()}
            disabled={openingChat}
            accessibilityRole="button"
          >
            <Text style={s.messageButtonText}>মেসেজ পাঠান</Text>
          </Pressable>
        ) : null}

        {/* Secondary details — sellers only, collapsed by default */}
        {listsProducts ? (
        <Pressable
          style={s.detailsToggle}
          onPress={() => setDetailsOpen((open) => !open)}
        >
          <Text style={s.detailsToggleText}>
            {detailsOpen ? "Hide store details" : "Store details"}
          </Text>
          <Image
            source={require("@/assets/images/icons/chevron-right.png")}
            style={[
              s.detailsChevron,
              detailsOpen && s.detailsChevronOpen,
            ]}
          />
        </Pressable>
        ) : null}

        {listsProducts && detailsOpen ? (
          <View style={s.detailsBody}>
            {profile.address ? (
              <Text style={s.detailLine}>Address: {profile.address}</Text>
            ) : null}
            {locationLine ? (
              <Text style={s.detailLine}>Area: {locationLine}</Text>
            ) : null}
            {!profile.address && !locationLine ? (
              <Text style={s.detailLine}>No extra details available</Text>
            ) : null}
          </View>
        ) : null}

        {listsProducts ? (
          <>
            <Text style={s.catalogHeading}>Products</Text>
            {products.length > 0 ? (
              <StoreProductSearch
                value={query}
                onChangeText={setQuery}
                placeholder="Search products in this store"
              />
            ) : null}
          </>
        ) : (
          <Text style={s.emptyCatalog}>
            এই ব্যবহারকারী পণ্য বিক্রি করেন না
          </Text>
        )}
      </View>
    );
  }, [
    profile,
    locationLine,
    products.length,
    detailsOpen,
    query,
    filteredProducts.length,
    user,
    openingChat,
  ]);

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#f5832b" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={s.center}>
        <Text>Profile not found</Text>
      </View>
    );
  }

  const listsProducts = isProductListingAccount(profile.store_type);

  return (
    <View style={s.container}>
      {/* Top bar */}
      <View style={sharedStyles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Image
            source={require("@/assets/images/icons/chevron-right.png")}
            style={sharedStyles.backIcon}
          />
        </Pressable>
        <Text style={s.headerTitle} numberOfLines={1}>
          {listsProducts
            ? profile.store_name || "Store"
            : profile.full_name || profile.store_name || "User"}
        </Text>
        <Pressable onPress={() => setMenuVisible(true)} hitSlop={8}>
          <Image
            source={require("@/assets/images/icons/dots.png")}
            style={s.moreIcon}
          />
        </Pressable>
      </View>

      {/* Overflow menu */}
      <Modal
        transparent
        visible={menuVisible}
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable style={s.modalOverlay} onPress={() => setMenuVisible(false)}>
          <View style={s.menuContainer}>
            <Pressable style={s.menuItem} onPress={handleBlockUser}>
              <Text style={{ color: "red", fontWeight: "500" }}>ইউজার ব্লক</Text>
            </Pressable>
            <View style={{ height: 1, backgroundColor: "#eee" }} />
            <Pressable style={s.menuItem} onPress={handleReportUser}>
              <Text style={{ fontWeight: "500" }}>রিপোর্ট করুন</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {listsProducts ? (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={s.productRow}
          contentContainerStyle={s.listContent}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <Text style={s.emptyCatalog}>
              {products.length === 0
                ? "No products listed yet"
                : "No products match your search"}
            </Text>
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <SingleProduct
              productImg={
                item.productImg
                  ? { uri: item.productImg }
                  : require("@/assets/images/product1.png")
              }
              title={item.name}
              price={String(item.price)}
              moq={item.moq}
              productId={item.id}
            />
          )}
        />
      ) : (
        <View style={s.listContent}>{listHeader}</View>
      )}

      <ConfirmModal
        visible={showBlockModal}
        title="ইউজার ব্লক"
        description={`আপনি কি ${profile.store_name || profile.full_name} কে ব্লক করতে চান?`}
        confirmText="ব্লক"
        cancelText="বাতিল"
        danger
        onCancel={() => setShowBlockModal(false)}
        onConfirm={async () => {
          setShowBlockModal(false);

          try {
            await blockUser(String(id));
            showAppAlert(
              "ব্লক হয়েছে",
              "ইউজারকে সফলভাবে ব্লক করা হয়েছে।",
              [{ text: "ঠিক আছে", onPress: () => navigation.goBack() }]
            );
          } catch (err: any) {
            if (
              err instanceof ApiError &&
              (err.status === 401 || err.message === "Not signed in")
            ) {
              showAppAlert("সাইন ইন প্রয়োজন", "ইউজার ব্লক করতে সাইন ইন করুন।");
              return;
            }
            if (
              err instanceof ApiError &&
              (err.code === "23505" || err.status === 409)
            ) {
              showAppAlert(
                "ইতিমধ্যে ব্লক",
                "আপনি এই ইউজারকে আগেই ব্লক করেছেন।"
              );
              return;
            }
            showAppAlert("সমস্যা", "কিছু সমস্যা হয়েছে। আবার চেষ্টা করুন।");
          }
        }}
      />
    </View>
  );
};

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f6f7fb",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f6f7fb",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    marginHorizontal: 8,
  },
  moreIcon: {
    width: 20,
    height: 20,
  },
  listContent: {
    paddingHorizontal: 15,
    paddingBottom: 40,
  },
  storeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingTop: 16,
    paddingBottom: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#e5e7eb",
  },
  storeMeta: {
    flex: 1,
    minWidth: 0,
  },
  storeName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  location: {
    marginTop: 3,
    fontSize: 13,
    color: "#6b7280",
  },
  messageButton: {
    backgroundColor: "#f5832b",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 6,
  },
  messageButtonBusy: {
    opacity: 0.6,
  },
  messageButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  detailsToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    marginBottom: 4,
  },
  detailsToggleText: {
    fontSize: 13,
    color: "#6b7280",
    fontWeight: "500",
  },
  detailsChevron: {
    width: 18,
    height: 18,
    opacity: 0.45,
    transform: [{ rotate: "90deg" }],
  },
  detailsChevronOpen: {
    transform: [{ rotate: "-90deg" }],
  },
  detailsBody: {
    paddingBottom: 12,
    gap: 4,
  },
  detailLine: {
    fontSize: 13,
    color: "#4b5563",
    lineHeight: 18,
  },
  catalogHeading: {
    fontSize: 17,
    fontWeight: "600",
    marginTop: 8,
    marginBottom: 12,
    color: "#111827",
  },
  productRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 10,
  },
  emptyCatalog: {
    marginTop: 8,
    marginBottom: 20,
    fontSize: 14,
    color: "#777",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.1)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
  },
  menuContainer: {
    marginTop: 56,
    marginRight: 16,
    backgroundColor: "#fff",
    borderRadius: 8,
    width: 150,
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  menuItem: {
    padding: 12,
  },
});

export default PublicProfile;
