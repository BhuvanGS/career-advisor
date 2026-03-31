import { connectToDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return Response.json(
        { error: 'Missing userId' },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    let profile = null;

    try {
      if (ObjectId.isValid(userId)) {
        profile = await db.collection('users').findOne({
          _id: new ObjectId(userId),
        });
      }
      if (!profile) {
        profile = await db.collection('users').findOne({ userId });
      }
    } catch (e) {
      console.log('[v0] Profile lookup error:', e);
    }

    if (!profile) {
      return Response.json(
        { error: 'Profile not found' },
        { status: 404 }
      );
    }

    return Response.json({ profile });
  } catch (error) {
    console.error('[v0] Profile GET error:', error);
    return Response.json(
      { error: 'Failed to fetch profile' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const profileData = await request.json();

    const { db } = await connectToDatabase();
    
    const { _id, ...rest } = profileData;

    if (_id) {
      // Update existing
      let query: any = { userId: _id };
      if (ObjectId.isValid(_id)) {
        query = { _id: new ObjectId(_id) };
      }

      const result = await db.collection('users').updateOne(
        query,
        {
          $set: {
            ...rest,
            updatedAt: new Date(),
          },
        }
      );
      return Response.json({
        success: true,
        id: _id,
        modifiedCount: result.modifiedCount,
      });
    } else {
      // Create new - handle duplicate email case
      try {
        const result = await db.collection('users').insertOne({
          ...rest,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        return Response.json({
          success: true,
          id: result.insertedId.toString(),
        });
      } catch (insertError: any) {
        // Handle duplicate key error (email already exists)
        if (insertError.code === 11000) {
          // Find existing profile by email and update it
          const existingProfile = await db.collection('users').findOne({
            email: rest.email
          });
          
          if (existingProfile) {
            const result = await db.collection('users').updateOne(
              { _id: existingProfile._id },
              {
                $set: {
                  ...rest,
                  updatedAt: new Date(),
                },
              }
            );
            return Response.json({
              success: true,
              id: existingProfile._id.toString(),
              modifiedCount: result.modifiedCount,
            });
          }
        }
        throw insertError;
      }
    }
  } catch (error) {
    console.error('[v0] Profile POST error:', error);
    return Response.json(
      { error: 'Failed to save profile' },
      { status: 500 }
    );
  }
}
