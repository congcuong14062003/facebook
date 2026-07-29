export const areFriends = async (prisma, firstId, secondId) => {
  if (firstId === secondId) return true;
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: firstId, addresseeId: secondId },
        { requesterId: secondId, addresseeId: firstId },
      ],
    },
    select: { id: true },
  });
  return Boolean(friendship);
};

export const isBlocked = async (prisma, firstId, secondId) => {
  if (!firstId || !secondId) return false;
  return Boolean(
    await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: firstId, blockedId: secondId },
          { blockerId: secondId, blockedId: firstId },
        ],
      },
      select: { id: true },
    }),
  );
};

export const parseIdList = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const serializeIdList = (value) =>
  JSON.stringify(Array.isArray(value) ? value : []);

export const canViewPost = async (prisma, post, viewerId) => {
  if (!post || post.deletedAt) return false;
  if (post.authorId === viewerId) return true;
  if (await isBlocked(prisma, post.authorId, viewerId)) return false;
  if (post.privacy === "PUBLIC") return true;
  if (post.privacy === "ONLY_ME") return false;

  const friends = await areFriends(prisma, post.authorId, viewerId);
  if (post.privacy === "FRIENDS") return friends;
  if (post.privacy === "FRIENDS_EXCEPT") {
    return friends && !parseIdList(post.excludedUserIds).includes(viewerId);
  }
  if (post.privacy === "SPECIFIC") {
    return parseIdList(post.specificUserIds).includes(viewerId);
  }
  return false;
};
