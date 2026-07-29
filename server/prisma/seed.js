import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "Demo@123";

const people = [
  ["Nguyễn Minh Anh", "minhanh", "minhanh@connecthub.vn", "Đà Nẵng", "Thiết kế sản phẩm"],
  ["Trần Quốc Bảo", "quocbao", "quocbao@connecthub.vn", "TP. Hồ Chí Minh", "Kỹ sư phần mềm"],
  ["Lê Thu Hà", "thuha", "thuha@connecthub.vn", "Hà Nội", "Nhiếp ảnh gia"],
  ["Phạm Gia Huy", "giahuy", "giahuy@connecthub.vn", "Cần Thơ", "Sinh viên"],
  ["Hoàng Ngọc Lan", "ngoclan", "ngoclan@connecthub.vn", "Huế", "Giáo viên"],
  ["Vũ Đức Long", "duclong", "duclong@connecthub.vn", "Hải Phòng", "Nhà sáng tạo nội dung"],
  ["Đặng Khánh Linh", "khanhlinh", "khanhlinh@connecthub.vn", "Đà Lạt", "Kiến trúc sư"],
  ["Bùi Tuấn Kiệt", "tuankiet", "tuankiet@connecthub.vn", "Nha Trang", "Huấn luyện viên"],
  ["Đỗ Mai Phương", "maiphuong", "maiphuong@connecthub.vn", "Hà Nội", "Chuyên viên marketing"],
  ["ConnectHub Admin", "admin", "admin@connecthub.vn", "Việt Nam", "Quản trị hệ thống"],
];

const postContents = [
  "Một ngày mới, một cơ hội mới để kết nối và học hỏi. Chúc mọi người thật nhiều năng lượng! #ConnectHub",
  "Vừa hoàn thành một dự án nhỏ mà mình đã ấp ủ từ lâu. Cảm giác biến ý tưởng thành hiện thực thật tuyệt.",
  "Cuối tuần này mọi người có kế hoạch gì không? Mình đang tìm một cung đường đi bộ nhẹ nhàng quanh thành phố.",
  "Chia sẻ một mẹo nhỏ: dành 15 phút mỗi sáng để sắp xếp ưu tiên giúp cả ngày tập trung hơn rất nhiều.",
  "Có ai đang đọc cuốn sách hay nào không? Gợi ý cho mình với nhé! #SachHay",
  "Bữa cơm nhà luôn là điều giản dị nhưng ấm áp nhất. Chúc cả nhà buổi tối vui vẻ.",
  "Hôm nay thử học một kỹ năng mới và nhận ra rằng bắt đầu chậm vẫn tốt hơn là không bắt đầu.",
  "Cà phê, một góc yên tĩnh và danh sách nhạc yêu thích — công thức cho buổi sáng hoàn hảo.",
  "Cảm ơn những người bạn đã luôn lắng nghe và đồng hành. Kết nối chân thành làm cuộc sống ý nghĩa hơn.",
  "Vừa khám phá một địa điểm rất đẹp trong thành phố. Nhất định sẽ quay lại vào một ngày gần đây.",
];

const run = async () => {
  if (process.argv.includes("--if-empty")) {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      console.log("Database đã có dữ liệu, bỏ qua bước seed.");
      return;
    }
  }

  await prisma.$transaction([
    prisma.adminLog.deleteMany(),
    prisma.searchHistory.deleteMany(),
    prisma.report.deleteMany(),
    prisma.groupPost.deleteMany(),
    prisma.groupMember.deleteMany(),
    prisma.group.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.messageRead.deleteMany(),
    prisma.message.deleteMany(),
    prisma.conversationMember.deleteMany(),
    prisma.conversation.deleteMany(),
    prisma.storyView.deleteMany(),
    prisma.story.deleteMany(),
    prisma.hiddenPost.deleteMany(),
    prisma.sharedPost.deleteMany(),
    prisma.savedPost.deleteMany(),
    prisma.commentReaction.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.postReaction.deleteMany(),
    prisma.postTag.deleteMany(),
    prisma.postMedia.deleteMany(),
    prisma.post.deleteMany(),
    prisma.block.deleteMany(),
    prisma.follow.deleteMany(),
    prisma.friendship.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.userProfile.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const users = [];
  for (let index = 0; index < people.length; index += 1) {
    const [fullName, username, email, currentCity, workplace] = people[index];
    users.push(
      await prisma.user.create({
        data: {
          fullName,
          username,
          email,
          passwordHash,
          dateOfBirth: new Date(1990 + (index % 10), index % 12, 5 + index),
          role: username === "admin" ? "ADMIN" : "USER",
          emailVerifiedAt: new Date(),
          lastActiveAt: new Date(Date.now() - index * 14 * 60 * 1000),
          isOnline: index < 4,
          profile: {
            create: {
              bio: `Xin chào, mình là ${fullName}. Mình tham gia ConnectHub để chia sẻ và kết nối.`,
              currentCity,
              hometown: index % 2 ? "Quảng Nam" : "Hà Nội",
              workplace,
              school: index % 3 === 0 ? "Đại học Quốc gia" : null,
              gender: index % 3 === 0 ? "FEMALE" : index % 3 === 1 ? "MALE" : "OTHER",
            },
          },
        },
      }),
    );
  }

  for (let index = 1; index <= 7; index += 1) {
    await prisma.friendship.create({
      data: {
        requesterId: users[0].id,
        addresseeId: users[index].id,
        status: "ACCEPTED",
        respondedAt: new Date(),
      },
    });
  }
  await prisma.friendship.create({
    data: { requesterId: users[8].id, addresseeId: users[0].id, status: "PENDING" },
  });
  await prisma.friendship.create({
    data: { requesterId: users[8].id, addresseeId: users[1].id, status: "ACCEPTED" },
  });

  for (let index = 0; index < 8; index += 1) {
    await prisma.follow.create({
      data: { followerId: users[index].id, followingId: users[(index + 1) % 8].id },
    });
  }

  const posts = [];
  for (let index = 0; index < 30; index += 1) {
    const author = users[index % 9];
    posts.push(
      await prisma.post.create({
        data: {
          authorId: author.id,
          content: postContents[index % postContents.length],
          privacy: index % 7 === 0 ? "FRIENDS" : "PUBLIC",
          feeling: index % 5 === 0 ? "Đang cảm thấy biết ơn" : null,
          location: index % 6 === 0 ? people[index % people.length][3] : null,
          createdAt: new Date(Date.now() - index * 65 * 60 * 1000),
        },
      }),
    );
  }

  for (let index = 0; index < posts.length; index += 1) {
    const reactionUsers = users.slice(0, 2 + (index % 5));
    for (let offset = 0; offset < reactionUsers.length; offset += 1) {
      await prisma.postReaction.create({
        data: {
          postId: posts[index].id,
          userId: reactionUsers[offset].id,
          type: ["LIKE", "LOVE", "HAHA", "WOW"][offset % 4],
        },
      });
    }
    await prisma.post.update({
      where: { id: posts[index].id },
      data: { reactionCount: reactionUsers.length },
    });
    if (index < 20) {
      const commentAuthor = users[(index + 2) % 9];
      await prisma.comment.create({
        data: {
          postId: posts[index].id,
          authorId: commentAuthor.id,
          content: index % 2 ? "Cảm ơn bạn đã chia sẻ nhé!" : "Mình rất đồng cảm với bài viết này.",
        },
      });
      await prisma.post.update({
        where: { id: posts[index].id },
        data: { commentCount: 1 },
      });
    }
  }

  await prisma.savedPost.createMany({
    data: posts.slice(1, 5).map((post) => ({ userId: users[0].id, postId: post.id })),
  });

  for (let index = 0; index < 5; index += 1) {
    await prisma.story.create({
      data: {
        authorId: users[index].id,
        mediaUrl: `https://picsum.photos/seed/connecthub-story-${index}/900/1600`,
        mediaType: "IMAGE",
        caption: ["Buổi sáng bình yên", "Một góc thành phố", "Hôm nay thật đẹp", "Đi để trải nghiệm", "Khoảnh khắc nhỏ"][index],
        privacy: index === 4 ? "PUBLIC" : "FRIENDS",
        expiresAt: new Date(Date.now() + (20 - index) * 60 * 60 * 1000),
      },
    });
  }

  const directKey = [users[0].id, users[1].id].sort().join(":");
  const conversation = await prisma.conversation.create({
    data: {
      type: "DIRECT",
      createdById: users[0].id,
      directKey,
      members: { create: [{ userId: users[0].id }, { userId: users[1].id }] },
    },
  });
  const messageTexts = [
    "Chào Bảo, dự án tuần này tiến triển thế nào rồi?",
    "Chào Anh! Mọi thứ khá ổn, mình vừa hoàn thành phần quan trọng nhất.",
    "Tuyệt quá. Khi nào rảnh gửi mình xem thử nhé.",
    "Được chứ, tối nay mình gửi cho bạn!",
    "Cảm ơn bạn, chúc một ngày làm việc hiệu quả.",
  ];
  for (let index = 0; index < messageTexts.length; index += 1) {
    const message = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: index % 2 === 0 ? users[0].id : users[1].id,
        content: messageTexts[index],
        status: "SEEN",
        createdAt: new Date(Date.now() - (messageTexts.length - index) * 12 * 60 * 1000),
      },
    });
    await prisma.messageRead.create({
      data: {
        messageId: message.id,
        userId: index % 2 === 0 ? users[1].id : users[0].id,
      },
    });
  }
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessageAt: new Date() },
  });

  const group = await prisma.group.create({
    data: {
      name: "Sống xanh mỗi ngày",
      slug: "song-xanh-moi-ngay",
      description: "Cộng đồng chia sẻ những thói quen nhỏ giúp cuộc sống bền vững hơn.",
      privacy: "PUBLIC",
      ownerId: users[2].id,
      members: {
        create: [
          { userId: users[2].id, role: "OWNER", status: "ACTIVE", joinedAt: new Date() },
          { userId: users[0].id, role: "MEMBER", status: "ACTIVE", joinedAt: new Date() },
          { userId: users[1].id, role: "MEMBER", status: "ACTIVE", joinedAt: new Date() },
        ],
      },
    },
  });
  const groupPost = await prisma.post.create({
    data: {
      authorId: users[2].id,
      content: "Tuần này cả nhóm thử mang theo bình nước cá nhân nhé! #SongXanh",
      privacy: "PUBLIC",
    },
  });
  await prisma.groupPost.create({
    data: {
      groupId: group.id,
      postId: groupPost.id,
      authorId: users[2].id,
      status: "APPROVED",
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        recipientId: users[0].id,
        actorId: users[8].id,
        type: "FRIEND_REQUEST",
        message: `${users[8].fullName} đã gửi lời mời kết bạn`,
        url: "/friends",
      },
      {
        recipientId: users[0].id,
        actorId: users[1].id,
        type: "POST_REACTION",
        entityType: "POST",
        entityId: posts[0].id,
        message: `${users[1].fullName} đã bày tỏ cảm xúc về bài viết của bạn`,
        url: `/posts/${posts[0].id}`,
      },
    ],
  });

  console.log("Seed ConnectHub hoàn tất");
  console.log(`User: minhanh@connecthub.vn / ${DEMO_PASSWORD}`);
  console.log(`Admin: admin@connecthub.vn / ${DEMO_PASSWORD}`);
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
