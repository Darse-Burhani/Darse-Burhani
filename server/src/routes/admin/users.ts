import { Router } from "express";
import prisma from "../../lib/prisma";
import { requireRole } from "../../middleware";
import { completelyDeleteUser } from "../../lib/user-deletion";
import { apiCacheMiddleware, cache } from "../../lib/cache";
import { sendPushToUser } from "../../lib/push";
import bcrypt from "bcryptjs";
const { hash } = bcrypt;

const router = Router();

router.get("/", requireRole("ADMIN", "TEACHER"), apiCacheMiddleware({ ttlMs: 30_000, tags: ["user"] }), async (req, res) => {
  try {
    
    const page = parseInt((req.query.page as string) || "1");
    const pageSize = parseInt((req.query.pageSize as string) || "50");
    const search = (req.query.search as string) || "";
    const role = (req.query.role as string) || "";
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = {
      deletedAt: null,
    };
    if (role && role !== "ALL" && ["ADMIN", "TEACHER", "STUDENT", "PARENT"].includes(role)) {
      where.role = role;
    }
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ];
    }

    const isAdmin = req.auth?.user?.role === "ADMIN";
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          ...(isAdmin ? { plainPassword: true } : {}),
          isActive: true,
          avatarUrl: true,
          createdAt: true,
          teacherProfile: {
            select: {
              id: true,
              employeeId: true,
              its: true,
              department: true,
              subCategory: true,
              roleTitle: true,
              khidmatMauze: true,
              farigYear: true,
              farigDarajah: true,
              aljameaDegree: true,
              hifzStatus: true,
              hifzYear: true,
              batchId: true,
              mobile: true,
              tEmail: true,
              age: true,
              photoUrl: true,
              portfolioEnabled: true,
              biometricHash: true,
              birthDateAd: true,
              birthDateH: true,
              classes: {
                where: { isActive: true },
                select: {
                  id: true,
                  name: true,
                  grade: true,
                  section: true,
                  subject: true,
                  roomNumber: true,
                },
              },
              masoolClasses: {
                where: { isActive: true },
                select: {
                  id: true,
                  name: true,
                  grade: true,
                  section: true,
                  subject: true,
                  roomNumber: true,
                },
              },
            },
          },
          studentProfile: {
            select: {
              id: true,
              studentId: true,
              grade: true,
              section: true,
              currentPoints: true,
              totalPoints: true,
              tier: true,
              its: true,
              trNo: true,
              status: true,
              hafizYear: true,
              watan: true,
              residentCity: true,
              address: true,
              mobileNumber: true,
              bloodGroup: true,
              dobGregorian: true,
              dobHijri: true,
              nameAr: true,
              age: true,
              fatherName: true,
              motherName: true,
              fatherOccupation: true,
              fatherEmail: true,
              motherEmail: true,
              fatherPhone: true,
              motherPhone: true,
              admissionYear: true,
              currentYear: true,
              darsId: true,
              externalSchooling: true,
              biometricHash: true,
              streakDays: true,
              walletBalance: true,
              reallyGoodAt: true,
              loveToStudy: true,
              loveForFun: true,
              classEnrollments: {
                where: { isActive: true },
                include: {
                  class: {
                    include: {
                      teacher: {
                        include: {
                          user: {
                            select: {
                              firstName: true,
                              lastName: true,
                              email: true,
                            },
                          },
                        },
                      },
                      masool: {
                        include: {
                          user: {
                            select: {
                              firstName: true,
                              lastName: true,
                              email: true,
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
              parentLinks: {
                include: {
                  parent: {
                    include: {
                      user: {
                        select: {
                          firstName: true,
                          lastName: true,
                          email: true,
                        },
                      },
                    },
                  },
                },
              },
              talabatProfile1447: {
                select: {
                  id: true,
                  vatan: true,
                  nationality: true,
                  dob: true,
                  age: true,
                  fatherOccupation: true,
                  motherOccupation: true,
                  course1: true,
                  course2: true,
                  course3: true,
                  course4: true,
                  activities: true,
                  otherExams: true,
                  behaviourRating: true,
                  communicationRating: true,
                  dedicationRating: true,
                  disciplineRating: true,
                  remarksMasool: true,
                  remarksTahfeez: true,
                  remarksTaleem: true,
                  remarksTadeeb: true,
                  remarksTanzeem: true,
                },
              },
            },
          },
          parentProfile: {
            select: {
              id: true,
              phone: true,
              secondaryPhone: true,
              occupation: true,
              address: true,
              city: true,
              watan: true,
              bloodGroup: true,
              its: true,
              relationType: true,
              notes: true,
              studentLinks: {
                select: {
                  id: true,
                  relationship: true,
                  student: {
                    select: {
                      id: true,
                      studentId: true,
                      its: true,
                      grade: true,
                      section: true,
                      mobileNumber: true,
                      user: {
                        select: {
                          firstName: true,
                          lastName: true,
                          avatarUrl: true,
                          email: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);

    // Fetch active classes once to link Asateezah by grade & section
    const activeClasses = await prisma.class.findMany({
      where: { isActive: true },
      include: {
        teacher: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
        },
        masool: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
        },
      },
    });

    const mappedUsers = users.map((u: any) => {
      let linkedAsateezah: any[] = [];
      if (u.studentProfile) {
        const tMap = new Map<string, any>();
        for (const enr of u.studentProfile.classEnrollments || []) {
          if (enr.class?.teacher) {
            const t = enr.class.teacher;
            tMap.set(t.id, {
              id: t.id,
              name: `${t.user?.firstName || ""} ${t.user?.lastName || ""}`.trim() || `Ustaaz ${t.its || t.employeeId}`,
              its: t.its || t.employeeId,
              roleTitle: t.roleTitle || "Class Teacher",
              department: t.department || "Attalimiyah",
              mobile: t.mobile,
              email: t.tEmail || t.user?.email,
            });
          }
          if (enr.class?.masool) {
            const m = enr.class.masool;
            tMap.set(m.id, {
              id: m.id,
              name: `${m.user?.firstName || ""} ${m.user?.lastName || ""}`.trim() || `Ustaaz ${m.its || m.employeeId}`,
              its: m.its || m.employeeId,
              roleTitle: "Class Masool (مسؤول)",
              department: m.department || "Attalimiyah",
              mobile: m.mobile,
              email: m.tEmail || m.user?.email,
            });
          }
        }
        for (const c of activeClasses) {
          if (c.grade === u.studentProfile.grade && c.section === u.studentProfile.section) {
            if (c.teacher && !tMap.has(c.teacher.id)) {
              const t = c.teacher;
              tMap.set(t.id, {
                id: t.id,
                name: `${t.user?.firstName || ""} ${t.user?.lastName || ""}`.trim() || `Ustaaz ${t.its || t.employeeId}`,
                its: t.its || t.employeeId,
                roleTitle: t.roleTitle || "Class Teacher",
                department: t.department || "Attalimiyah",
                mobile: t.mobile,
                email: t.tEmail || t.user?.email,
              });
            }
            if (c.masool && !tMap.has(c.masool.id)) {
              const m = c.masool;
              tMap.set(m.id, {
                id: m.id,
                name: `${m.user?.firstName || ""} ${m.user?.lastName || ""}`.trim() || `Ustaaz ${m.its || m.employeeId}`,
                its: m.its || m.employeeId,
                roleTitle: "Class Masool (مسؤول)",
                department: m.department || "Attalimiyah",
                mobile: m.mobile,
                email: m.tEmail || m.user?.email,
              });
            }
          }
        }
        linkedAsateezah = Array.from(tMap.values());
      }

      return {
        ...u,
        avatarUrl: u.avatarUrl || (u.role === "ADMIN" ? "/logo.png" : null),
        studentProfile: u.studentProfile ? {
          ...u.studentProfile,
          linkedAsateezah,
        } : null,
      };
    });

    return res.json({
      success: true,
      data: mappedUsers,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    });
  } catch (error) {
    console.error("Users fetch error:", error);
    return res.status(500).json({ success: false, error: "Failed to fetch users" });
  }
});

router.post("/", requireRole("ADMIN"), async (req, res) => {
  try {
    
    const body = req.body as Record<string, any>;
    const {
      email,
      password,
      firstName,
      lastName,
      role,
      employeeId,
      department,
      subjects,
      grade,
      section,
      phone,
      its,
      trNo,
      motherName,
      fatherName,
      fatherOccupation,
      age,
      status,
      bloodGroup,
      dobGregorian,
      dobHijri,
      hafizYear,
      nameAr,
      fatherEmail,
      motherEmail,
      fatherPhone,
      motherPhone,
      admissionYear,
      currentYear,
      darsId,
      externalSchooling,
      watan,
      residentCity,
      address,
      mobileNumber,
    } = body;

    if (!email || !password || !firstName || !lastName || !role) {
      return res.status(400).json({ success: false, error: "Missing required fields (Email, Password, First Name, Last Name, Role)" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existingEmail = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existingEmail) {
      return res.status(409).json({ success: false, error: `Email "${cleanEmail}" is already registered to another user.` });
    }

    // Check ITS duplicate for student
    if (role === "STUDENT" && its) {
      const cleanIts = its.trim();
      const existingStudent = await prisma.studentProfile.findFirst({
        where: {
          OR: [{ its: cleanIts }, { studentId: cleanIts }],
        },
      });
      if (existingStudent) {
        return res.status(409).json({ success: false, error: `Student with ITS / ID "${cleanIts}" is already registered.` });
      }
    }

    // Check Employee ID duplicate for teacher
    if (role === "TEACHER" && (employeeId || its)) {
      const cleanEmpId = (employeeId || its).trim();
      const existingTeacher = await prisma.teacherProfile.findFirst({
        where: {
          OR: [{ employeeId: cleanEmpId }, { its: cleanEmpId }],
        },
      });
      if (existingTeacher) {
        return res.status(409).json({ success: false, error: `Teacher with Employee ID / ITS "${cleanEmpId}" already exists.` });
      }
    }

    const passwordHash = await hash(password, 12);

    // Sanitize enum and numeric types
    const validStudentStatus = status === "HAFIZ" || status === "SANAH" ? status : null;
    const parsedAge = age && !isNaN(parseInt(String(age), 10)) ? parseInt(String(age), 10) : null;
    const parsedDob = dobGregorian && !isNaN(new Date(dobGregorian).getTime()) ? new Date(dobGregorian) : null;

    const user = await prisma.user.create({
      data: {
        email: cleanEmail,
        passwordHash,
        plainPassword: password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role,
        avatarUrl: role === "ADMIN" ? "/logo.png" : undefined,
        ...(role === "TEACHER" && {
          teacherProfile: {
            create: {
              employeeId: employeeId?.trim() || its?.trim() || `TCH-${Date.now()}`,
              its: its?.trim() || null,
              biometricHash: employeeId?.trim() || its?.trim() || cleanEmail,
              department: department?.trim() || null,
              subjects: Array.isArray(subjects) ? subjects : subjects ? [String(subjects)] : [],
              khidmatMauze: body.khidmatMauze?.trim() || null,
              mobile: phone?.trim() || mobileNumber?.trim() || null,
              tEmail: cleanEmail,
              roleTitle: body.roleTitle?.trim() || null,
            },
          },
        }),
        ...(role === "STUDENT" && {
          studentProfile: {
            create: {
              studentId: its?.trim() || `STU-${Date.now()}`,
              grade: String(grade || "1").trim(),
              section: String(section || "A").trim(),
              its: its?.trim() || null,
              trNo: trNo?.trim() || null,
              motherName: motherName?.trim() || null,
              fatherName: fatherName?.trim() || null,
              fatherOccupation: fatherOccupation?.trim() || null,
              age: parsedAge,
              status: validStudentStatus,
              bloodGroup: bloodGroup?.trim() || null,
              dobGregorian: parsedDob,
              dobHijri: dobHijri?.trim() || null,
              hafizYear: hafizYear?.trim() || null,
              nameAr: nameAr?.trim() || null,
              fatherEmail: fatherEmail?.trim() || null,
              motherEmail: motherEmail?.trim() || null,
              fatherPhone: fatherPhone?.trim() || null,
              motherPhone: motherPhone?.trim() || null,
              admissionYear: admissionYear?.trim() || null,
              currentYear: currentYear?.trim() || null,
              darsId: darsId?.trim() || null,
              externalSchooling: externalSchooling?.trim() || null,
              watan: watan?.trim() || null,
              residentCity: residentCity?.trim() || null,
              address: address?.trim() || null,
              mobileNumber: mobileNumber?.trim() || null,
            },
          },
        }),
        ...(role === "PARENT" && {
          parentProfile: {
            create: {
              phone: phone?.trim() || null,
              secondaryPhone: body.secondaryPhone?.trim() || null,
              occupation: body.occupation?.trim() || null,
              address: address?.trim() || null,
              city: body.city?.trim() || residentCity?.trim() || null,
              watan: watan?.trim() || null,
              bloodGroup: bloodGroup?.trim() || null,
              its: its?.trim() || null,
              relationType: body.relationType?.trim() || null,
              notes: body.notes?.trim() || null,
            },
          },
        }),
      },
    });

    try {
      await prisma.notification.create({
        data: {
          userId: user.id,
          title: "Welcome to Darse Burhani",
          body: `Your ${role.toLowerCase()} account has been created. Sign in to access the portal.`,
          type: "WELCOME",
          link: role === "STUDENT" ? "/talabat" : `/${role.toLowerCase()}`,
        },
      });
    } catch {
      // Non-critical notification failure
    }

    // ── NOTIFY USER & DISPATCH PUSH NOTIFICATION ──
    const targetLink = user.role === "STUDENT" ? "/talabat/profile" : user.role === "TEACHER" ? "/teacher/profile" : "/parent/settings";
    await prisma.notification.create({
      data: {
        userId: user.id,
        title: "Account Profile Updated",
        body: `Your official profile details have been updated by the administration.`,
        type: "PROFILE_UPDATE",
        link: targetLink,
        priority: "HIGH",
      },
    }).catch(() => {});

    await sendPushToUser(user.id, {
      title: "Profile Updated by Administration",
      body: `Your account profile has been updated by administration. Tap to review.`,
      url: targetLink,
      tag: `profile-update-${Date.now()}`,
    }).catch(() => {});

    cache.invalidateTag("notifications");
    cache.invalidateTag("user");
    cache.invalidateTag("dashboard");

    return res.status(201).json({ success: true, data: { id: user.id, email: user.email } });
  } catch (error: any) {
    console.error("User create error:", error);
    if (error?.code === "P2002") {
      return res.status(409).json({
        success: false,
        error: "A user or profile with this email, ITS, or ID already exists in the system.",
      });
    }
    return res.status(500).json({ success: false, error: error?.message || "Failed to create user" });
  }
});

router.put("/", requireRole("ADMIN"), async (req, res) => {
  try {
    
    const body = req.body as Record<string, any>;
    const { id, firstName, lastName, email, isActive, portfolioEnabled, avatarUrl } = body;

    if (!id) {
      return res.status(400).json({ success: false, error: "User ID required" });
    }

    // Check if email is being changed and if it already exists
    if (email) {
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser && existingUser.id !== id) {
        return res.status(409).json({ success: false, error: "Email already exists" });
      }
    }

    const userData: Record<string, any> = {};
    if (firstName !== undefined) userData.firstName = firstName.trim();
    if (lastName !== undefined) userData.lastName = lastName.trim();
    if (email !== undefined) userData.email = email.trim();
    if (isActive !== undefined) userData.isActive = isActive;
    if (avatarUrl !== undefined) userData.avatarUrl = avatarUrl || null;

    const user = await prisma.user.update({
      where: { id },
      data: userData,
    });

    // Update teacher profile if user is TEACHER
    if (user.role === "TEACHER") {
      let teacherProfile = await prisma.teacherProfile.findUnique({ where: { userId: id } });
      if (!teacherProfile) {
        teacherProfile = await prisma.teacherProfile.create({
          data: {
            userId: id,
            employeeId: body.employeeId?.trim() || body.its?.trim() || `TCH-${Date.now()}`,
            its: body.its?.trim() || null,
            biometricHash: body.biometricHash?.trim() || body.employeeId?.trim() || body.its?.trim() || user.email,
          },
        });
      }
      if (teacherProfile) {
        const teacherData: Record<string, any> = {};
        if (portfolioEnabled !== undefined) teacherData.portfolioEnabled = portfolioEnabled;
        if (avatarUrl !== undefined) teacherData.photoUrl = avatarUrl || null;
        if (body.photoUrl !== undefined) teacherData.photoUrl = body.photoUrl || null;
        if (body.department !== undefined) teacherData.department = body.department?.trim() || null;
        if (body.khidmatMauze !== undefined) teacherData.khidmatMauze = body.khidmatMauze?.trim() || null;
        if (body.phone !== undefined) teacherData.mobile = body.phone?.trim() || null;
        if (body.mobile !== undefined) teacherData.mobile = body.mobile?.trim() || null;
        if (body.biometricHash !== undefined) teacherData.biometricHash = body.biometricHash?.trim() || null;
        if (body.employeeId !== undefined && !teacherProfile.biometricHash) teacherData.biometricHash = body.employeeId?.trim() || null;
        if (body.its !== undefined && !teacherProfile.biometricHash) teacherData.biometricHash = body.its?.trim() || null;
        if (body.roleTitle !== undefined) teacherData.roleTitle = body.roleTitle?.trim() || null;
        if (body.khidmatYear !== undefined) teacherData.khidmatYear = body.khidmatYear?.trim() || null;
        if (body.farigYear !== undefined) teacherData.farigYear = body.farigYear?.trim() || null;
        if (body.farigDarajah !== undefined) teacherData.farigDarajah = body.farigDarajah?.trim() || null;
        if (body.aljameaDegree !== undefined) teacherData.aljameaDegree = body.aljameaDegree?.trim() || null;
        if (body.hifzStatus !== undefined) teacherData.hifzStatus = body.hifzStatus?.trim() || null;
        if (body.hifzYear !== undefined) teacherData.hifzYear = body.hifzYear?.trim() || null;
        if (body.tEmail !== undefined) teacherData.tEmail = body.tEmail?.trim() || null;
        if (body.subCategory !== undefined) teacherData.subCategory = body.subCategory?.trim() || null;
        if (body.batchId !== undefined) teacherData.batchId = body.batchId?.trim() || null;
        if (body.age !== undefined) teacherData.age = !isNaN(parseInt(String(body.age), 10)) ? parseInt(String(body.age), 10) : null;
        if (body.birthDateH !== undefined) teacherData.birthDateH = body.birthDateH?.trim() || null;
        if (body.birthDateAd !== undefined) teacherData.birthDateAd = body.birthDateAd && !isNaN(new Date(body.birthDateAd).getTime()) ? new Date(body.birthDateAd) : null;

        if (Object.keys(teacherData).length > 0) {
          await prisma.teacherProfile.update({
            where: { id: teacherProfile.id },
            data: teacherData,
          });
        }
      }
    }

    // Update student profile if user is STUDENT
    if (user.role === "STUDENT") {
      const studentProfile = await prisma.studentProfile.findUnique({ where: { userId: id } });
      if (studentProfile) {
        const studentData: Record<string, any> = {};
        if (body.watan !== undefined) studentData.watan = body.watan?.trim() || null;
        if (body.grade !== undefined) studentData.grade = String(body.grade).trim();
        if (body.section !== undefined) studentData.section = String(body.section).trim();
        if (body.phone !== undefined) {
          studentData.mobileNumber = body.phone?.trim() || null;
          studentData.fatherPhone = body.phone?.trim() || null;
        }
        if (body.mobileNumber !== undefined) studentData.mobileNumber = body.mobileNumber?.trim() || null;
        if (body.nameAr !== undefined) studentData.nameAr = body.nameAr?.trim() || null;
        if (body.bloodGroup !== undefined) studentData.bloodGroup = body.bloodGroup?.trim() || null;
        if (body.dobHijri !== undefined) studentData.dobHijri = body.dobHijri?.trim() || null;
        if (body.dobGregorian !== undefined) studentData.dobGregorian = body.dobGregorian && !isNaN(new Date(body.dobGregorian).getTime()) ? new Date(body.dobGregorian) : null;
        if (body.age !== undefined) studentData.age = !isNaN(parseInt(String(body.age), 10)) ? parseInt(String(body.age), 10) : null;
        if (body.residentCity !== undefined) studentData.residentCity = body.residentCity?.trim() || null;
        if (body.address !== undefined) studentData.address = body.address?.trim() || null;
        if (body.fatherName !== undefined) studentData.fatherName = body.fatherName?.trim() || null;
        if (body.motherName !== undefined) studentData.motherName = body.motherName?.trim() || null;
        if (body.fatherOccupation !== undefined) studentData.fatherOccupation = body.fatherOccupation?.trim() || null;
        if (body.fatherEmail !== undefined) studentData.fatherEmail = body.fatherEmail?.trim() || null;
        if (body.motherEmail !== undefined) studentData.motherEmail = body.motherEmail?.trim() || null;
        if (body.fatherPhone !== undefined) studentData.fatherPhone = body.fatherPhone?.trim() || null;
        if (body.motherPhone !== undefined) studentData.motherPhone = body.motherPhone?.trim() || null;
        if (body.status !== undefined) studentData.status = (body.status === "HAFIZ" || body.status === "SANAH") ? body.status : null;
        if (body.hafizYear !== undefined) studentData.hafizYear = body.hafizYear?.trim() || null;
        if (body.admissionYear !== undefined) studentData.admissionYear = body.admissionYear?.trim() || null;
        if (body.currentYear !== undefined) studentData.currentYear = body.currentYear?.trim() || null;
        if (body.darsId !== undefined) studentData.darsId = body.darsId?.trim() || null;
        if (body.externalSchooling !== undefined) studentData.externalSchooling = body.externalSchooling?.trim() || null;
        if (body.biometricHash !== undefined) studentData.biometricHash = body.biometricHash?.trim() || null;
        if (body.walletBalance !== undefined) studentData.walletBalance = parseInt(String(body.walletBalance), 10) || 0;
        if (body.currentPoints !== undefined) studentData.currentPoints = parseInt(String(body.currentPoints), 10) || 0;

        if (Object.keys(studentData).length > 0) {
          await prisma.studentProfile.update({
            where: { id: studentProfile.id },
            data: studentData,
          });
        }
      }
    }

    // Update parent profile if user is PARENT
    if (user.role === "PARENT") {
      const parentProfileData: Record<string, any> = {};
      if (body.phone !== undefined) parentProfileData.phone = body.phone?.trim() || null;
      if (body.secondaryPhone !== undefined) parentProfileData.secondaryPhone = body.secondaryPhone?.trim() || null;
      if (body.occupation !== undefined) parentProfileData.occupation = body.occupation?.trim() || null;
      if (body.address !== undefined) parentProfileData.address = body.address?.trim() || null;
      if (body.city !== undefined) parentProfileData.city = body.city?.trim() || null;
      if (body.watan !== undefined) parentProfileData.watan = body.watan?.trim() || null;
      if (body.bloodGroup !== undefined) parentProfileData.bloodGroup = body.bloodGroup?.trim() || null;
      if (body.its !== undefined) parentProfileData.its = body.its?.trim() || null;
      if (body.relationType !== undefined) parentProfileData.relationType = body.relationType?.trim() || null;
      if (body.notes !== undefined) parentProfileData.notes = body.notes?.trim() || null;

      if (Object.keys(parentProfileData).length > 0) {
        await prisma.parentProfile.upsert({
          where: { userId: id },
          update: parentProfileData,
          create: {
            userId: id,
            ...parentProfileData,
          },
        });
      }
    }

    // ── NOTIFY USER & DISPATCH PUSH NOTIFICATION ──
    const notifyUser = body.notifyUser !== false;
    const adminNote = typeof body.adminNote === "string" ? body.adminNote.trim() : "";

    if (notifyUser) {
      const targetLink = user.role === "STUDENT" ? "/talabat/profile" : user.role === "TEACHER" ? "/teacher/profile" : "/parent/settings";
      const notifBody = adminNote
        ? `Your official profile details have been updated by administration. Note: "${adminNote}"`
        : `Your official profile details have been updated by the administration.`;

      await prisma.notification.create({
        data: {
          userId: id,
          title: "Account Profile Updated",
          body: notifBody,
          type: "PROFILE_UPDATE",
          link: targetLink,
          priority: "HIGH",
        },
      }).catch(() => {});

      await sendPushToUser(id, {
        title: "Profile Updated by Administration",
        body: adminNote ? `Profile updated: ${adminNote}` : `Your account profile has been updated by administration. Tap to review.`,
        url: targetLink,
        tag: `profile-update-${Date.now()}`,
      }).catch(() => {});
    }

    cache.invalidateTag("notifications");
    cache.invalidateTag("user");
    cache.invalidateTag("dashboard");

    return res.json({ success: true, data: user });
  } catch (error) {
    console.error("User update error:", error);
    return res.status(500).json({ success: false, error: "Failed to update user" });
  }
});

// POST /api/admin/users/clear-avatars
router.post("/clear-avatars", requireRole("ADMIN"), async (req, res) => {
  try {
    const { userId, role } = req.body as { userId?: string; role?: string };

    if (userId) {
      await prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: null },
      });
      await prisma.teacherProfile.updateMany({
        where: { userId },
        data: { photoUrl: null },
      });
      cache.invalidateTag("user");
      return res.json({ success: true, message: "User profile image cleared successfully" });
    }

    const where: Record<string, any> = {};
    if (role && role !== "ALL") {
      where.role = role;
    }

    const [userUpdate, teacherUpdate] = await Promise.all([
      prisma.user.updateMany({
        where,
        data: { avatarUrl: null },
      }),
      prisma.teacherProfile.updateMany({
        data: { photoUrl: null },
      }),
    ]);

    cache.invalidateTag("user");
    cache.invalidateTag("teacherprofile");
    cache.invalidateTag("studentprofile");

    return res.json({
      success: true,
      message: `Cleared avatar images for ${userUpdate.count} users and ${teacherUpdate.count} faculty profiles.`,
    });
  } catch (error) {
    console.error("Clear avatars error:", error);
    return res.status(500).json({ success: false, error: "Failed to clear profile images" });
  }
});

router.delete("/", requireRole("ADMIN"), async (req, res) => {
  try {
    const id = (req.query.id as string) || (req.query.userId as string) || (req.body?.id as string) || (req.body?.userId as string);

    if (!id) {
      return res.status(400).json({ success: false, error: "User ID required" });
    }

    const result = await completelyDeleteUser(id);
    cache.invalidateTag("user");
    cache.invalidateTag("studentprofile");
    cache.invalidateTag("teacherprofile");
    cache.invalidateTag("parentprofile");
    cache.invalidateTag("dashboard");
    cache.invalidateTag("stats");
    return res.json({
      success: true,
      message: "User profile completely purged from database and biometric terminals.",
      data: result,
    });
  } catch (error: any) {
    console.error("User complete delete error:", error);
    const status = error?.message?.includes("Master system administrator") ? 403 : 400;
    return res.status(status).json({ success: false, error: error?.message || "Failed to delete user" });
  }
});

router.delete("/:id", requireRole("ADMIN"), async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, error: "User ID required" });
    }

    const result = await completelyDeleteUser(id);
    cache.invalidateTag("user");
    cache.invalidateTag("studentprofile");
    cache.invalidateTag("teacherprofile");
    cache.invalidateTag("parentprofile");
    cache.invalidateTag("dashboard");
    cache.invalidateTag("stats");
    return res.json({
      success: true,
      message: "User profile completely purged from database and biometric terminals.",
      data: result,
    });
  } catch (error: any) {
    console.error("User complete delete error:", error);
    const status = error?.message?.includes("Master system administrator") ? 403 : 400;
    return res.status(status).json({ success: false, error: error?.message || "Failed to delete user" });
  }
});

// POST /api/admin/users/reset-password
router.post("/reset-password", requireRole("ADMIN"), async (req, res) => {
  try {
    const { userId, newPassword } = req.body as { userId?: string; newPassword?: string };

    if (!userId || !newPassword) {
      return res.status(400).json({ success: false, error: "User ID and new password are required" });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, error: "Password must be at least 6 characters long" });
    }

    const passwordHash = await hash(newPassword, 12);

    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        plainPassword: newPassword,
      },
    });

    // Invalidate active sessions and cached user/parent listings
    await prisma.session.deleteMany({ where: { userId } });
    cache.invalidateTag("user");
    cache.invalidateTag("parents");

    return res.json({ success: true, message: "User password reset successfully" });
  } catch (error) {
    console.error("Admin user reset password error:", error);
    return res.status(500).json({ success: false, error: "Failed to reset password" });
  }
});

// POST /api/admin/users/cleanup-orphaned
// Purges any orphaned profiles, dangling ghost records, or inactive/deleted users not in current count
router.post("/cleanup-orphaned", requireRole("ADMIN"), async (req, res) => {
  try {
    const allUsers = await prisma.user.findMany({ select: { id: true, role: true, deletedAt: true } });
    const userIds = new Set(allUsers.map((u) => u.id));
    const activeTeacherUserIds = new Set(allUsers.filter((u) => u.role === "TEACHER" && !u.deletedAt).map((u) => u.id));

    // 1. Orphaned TeacherProfiles
    const allTeacherProfiles = await prisma.teacherProfile.findMany({ select: { id: true, userId: true, employeeId: true } });
    const orphanedTeachers = allTeacherProfiles.filter((tp) => !userIds.has(tp.userId) || !activeTeacherUserIds.has(tp.userId));

    let deletedTeacherCount = 0;
    for (const otp of orphanedTeachers) {
      await prisma.teacherPortalAssignment.deleteMany({ where: { teacherId: otp.id } }).catch(() => {});
      await prisma.teacherAttendanceRecord.deleteMany({ where: { teacherId: otp.id } }).catch(() => {});
      await prisma.medicalExemption.deleteMany({ where: { teacherId: otp.id } }).catch(() => {});
      await prisma.pointLog.deleteMany({ where: { teacherId: otp.id } }).catch(() => {});
      await prisma.attendanceAuditLog.deleteMany({ where: { teacherId: otp.id } }).catch(() => {});
      await prisma.teacherProfile.delete({ where: { id: otp.id } }).catch(() => {});
      deletedTeacherCount++;
    }

    // 2. Ghost users with deletedAt
    const softDeletedUsers = allUsers.filter((u) => u.deletedAt !== null);
    let deletedUserCount = 0;
    for (const sdu of softDeletedUsers) {
      await completelyDeleteUser(sdu.id).catch(() => {});
      deletedUserCount++;
    }

    // Invalidate all caches
    cache.invalidateTag("user");
    cache.invalidateTag("teacherprofile");
    cache.invalidateTag("studentprofile");
    cache.invalidateTag("dashboard");
    cache.invalidateTag("stats");

    return res.json({
      success: true,
      message: `Cleaned up ${deletedTeacherCount} orphaned faculty profile(s) and purged ${deletedUserCount} soft-deleted user(s).`,
      data: {
        purgedTeachers: deletedTeacherCount,
        purgedUsers: deletedUserCount,
      },
    });
  } catch (error: any) {
    console.error("Cleanup orphaned users error:", error);
    return res.status(500).json({ success: false, error: error?.message || "Failed to cleanup orphaned profiles" });
  }
});

// POST /api/admin/users/reassign-faculty — Transfer one faculty member's
// workload to another (subjects, timetable periods, classes, takhteet,
// portal authority, hifz assignments, badals). Used when an ustaz is
// replaced so no timetable period or module is left orphaned.
router.post("/reassign-faculty", requireRole("ADMIN"), async (req, res) => {
  try {
    const { sourceTeacherId, targetTeacherId, deactivateSource } = req.body as {
      sourceTeacherId?: string;
      targetTeacherId?: string;
      deactivateSource?: boolean;
    };

    if (!sourceTeacherId || !targetTeacherId) {
      return res.status(400).json({ success: false, error: "sourceTeacherId and targetTeacherId are required" });
    }
    if (sourceTeacherId === targetTeacherId) {
      return res.status(400).json({ success: false, error: "Source and target faculty must be different" });
    }

    const [source, target] = await Promise.all([
      prisma.teacherProfile.findUnique({
        where: { id: sourceTeacherId },
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
      }),
      prisma.teacherProfile.findUnique({
        where: { id: targetTeacherId },
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
      }),
    ]);
    if (!source || !target) {
      return res.status(404).json({ success: false, error: "Faculty profile not found" });
    }

    const sourceName = `${source.user.firstName || ""} ${source.user.lastName || ""}`.trim();
    const targetName = `${target.user.firstName || ""} ${target.user.lastName || ""}`.trim();

    // Union of subjects — the target inherits everything the source taught
    const mergedSubjects = Array.from(
      new Set([...(target.subjects || []), ...(source.subjects || [])])
    ).sort();

    const summary = await prisma.$transaction(async (tx) => {
      const timetableSlots = await tx.timetableSlot.updateMany({
        where: { teacherId: source.id },
        data: { teacherId: target.id },
      });
      const teachingClasses = await tx.class.updateMany({
        where: { teacherId: source.id },
        data: { teacherId: target.id },
      });
      const masoolClasses = await tx.class.updateMany({
        where: { masoolId: source.id },
        data: { masoolId: target.id },
      });
      const takhteetPlans = await tx.takhteetPlan.updateMany({
        where: { teacherId: source.id },
        data: { teacherId: target.id },
      });
      const hifzMuhaffiz = await tx.hifzMarhalaAssignment.updateMany({
        where: { facultyId: source.id },
        data: { facultyId: target.id },
      });
      const hifzMusaid = await tx.hifzMarhalaAssignment.updateMany({
        where: { musaidId: source.id },
        data: { musaidId: target.id },
      });
      const badalsOriginal = await tx.timetableBadal.updateMany({
        where: { originalTeacherId: source.id },
        data: { originalTeacherId: target.id },
      });
      const badalsSubstitute = await tx.timetableBadal.updateMany({
        where: { badalTeacherId: source.id },
        data: { badalTeacherId: target.id },
      });
      const medicalExemptions = await tx.medicalExemption.updateMany({
        where: { teacherId: source.id },
        data: { teacherId: target.id },
      });

      // Portal authority — unique per (teacher, portalType): re-point rows
      // the target doesn't hold yet, deactivate the rest.
      const sourcePortals = await tx.teacherPortalAssignment.findMany({
        where: { teacherId: source.id },
      });
      let portalTransferred = 0;
      for (const pa of sourcePortals) {
        const targetHas = await tx.teacherPortalAssignment.findUnique({
          where: { teacherId_portalType: { teacherId: target.id, portalType: pa.portalType } },
        });
        if (!targetHas) {
          await tx.teacherPortalAssignment.update({
            where: { id: pa.id },
            data: { teacherId: target.id },
          });
          portalTransferred++;
        } else {
          await tx.teacherPortalAssignment.update({
            where: { id: pa.id },
            data: { isActive: false },
          });
        }
      }

      // Subjects: the target inherits the full merged list
      await tx.teacherProfile.update({
        where: { id: target.id },
        data: { subjects: mergedSubjects },
      });

      return {
        timetableSlots: timetableSlots.count,
        teachingClasses: teachingClasses.count,
        masoolClasses: masoolClasses.count,
        takhteetPlans: takhteetPlans.count,
        hifzAssignments: hifzMuhaffiz.count + hifzMusaid.count,
        badals: badalsOriginal.count + badalsSubstitute.count,
        medicalExemptions: medicalExemptions.count,
        portalAssignments: portalTransferred,
        subjects: mergedSubjects.length,
      };
    });

    if (deactivateSource) {
      await prisma.user.update({
        where: { id: source.userId },
        data: { isActive: false },
      });
    }

    // Invalidate the caches that surface any of the moved records
    for (const tag of [
      "user",
      "teacherprofile",
      "timetable",
      "timetablebadal",
      "takhteet",
      "class",
      "portal",
      "hifz",
      "dashboard",
      "stats",
    ]) {
      cache.invalidateTag(tag);
    }
    cache.invalidateKey("admin:takhteet");

    return res.json({
      success: true,
      message: `Reassigned ${summary.timetableSlots} timetable period(s) and ${summary.subjects} subject(s) from ${sourceName} to ${targetName}.`,
      data: { summary, sourceName, targetName, mergedSubjects },
    });
  } catch (error) {
    console.error("Reassign faculty error:", error);
    return res.status(500).json({ success: false, error: "Failed to reassign faculty workload" });
  }
});

export default router;
