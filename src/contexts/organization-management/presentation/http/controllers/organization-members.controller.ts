import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { ActivateOrganizationMemberCommand } from '../../../application/commands/activate-organization-member/activate-organization-member.command.js';
import {
  AddOrganizationMemberCommand,
  type AddOrganizationMemberResult,
} from '../../../application/commands/add-organization-member/add-organization-member.command.js';
import {
  CreateMembershipInvitationCommand,
  type CreateMembershipInvitationCommandInput,
  type CreateMembershipInvitationResult,
} from '../../../application/commands/create-membership-invitation/create-membership-invitation.command.js';
import { RemoveOrganizationMemberCommand } from '../../../application/commands/remove-organization-member/remove-organization-member.command.js';
import { RevokeMembershipInvitationCommand } from '../../../application/commands/revoke-membership-invitation/revoke-membership-invitation.command.js';
import { SuspendOrganizationMemberCommand } from '../../../application/commands/suspend-organization-member/suspend-organization-member.command.js';
import { GetMembershipInvitationsQuery } from '../../../application/queries/get-membership-invitations/get-membership-invitations.query.js';
import { GetOrganizationMemberByIdQuery } from '../../../application/queries/get-organization-member-by-id/get-organization-member-by-id.query.js';
import { GetOrganizationMembersQuery } from '../../../application/queries/get-organization-members/get-organization-members.query.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../domain/types/membership-invitation-scope.js';
import { AddOrganizationMemberResponseDto } from '../dto/add-organization-member-response.dto.js';
import { AddOrganizationMemberDto } from '../dto/add-organization-member.dto.js';
import { CreateMembershipInvitationResponseDto } from '../dto/create-membership-invitation-response.dto.js';
import { CreateMembershipInvitationDto } from '../dto/create-membership-invitation.dto.js';
import { GetMembershipInvitationsQueryDto } from '../dto/get-membership-invitations-query.dto.js';
import { GetMembershipInvitationsResponseDto } from '../dto/get-membership-invitations-response.dto.js';
import { GetOrganizationMemberByIdResponseDto } from '../dto/get-organization-member-by-id-response.dto.js';
import { GetOrganizationMembersQueryDto } from '../dto/get-organization-members-query.dto.js';
import { GetOrganizationMembersResponseDto } from '../dto/get-organization-members-response.dto.js';

@ApiTags('Organization Members')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('organizations/:organizationId/members')
export class OrganizationMembersController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Add an existing user to an organization',
    description:
      'Directly adds an existing active user as an active member of the organization.',
  })
  @ApiCreatedResponse({
    description: 'Organization member successfully added.',
    type: AddOrganizationMemberResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Invalid request data.',
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiForbiddenResponse({
    description: 'The actor is not allowed to add organization members.',
  })
  @ApiNotFoundResponse({
    description: 'Organization or user not found.',
  })
  @ApiConflictResponse({
    description:
      'Organization is suspended, user is not active, or membership already exists.',
  })
  async addOrganizationMember(
    @Param('organizationId') organizationId: string,
    @Body() body: AddOrganizationMemberDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddOrganizationMemberResponseDto> {
    const result = await this.commandBus.execute<AddOrganizationMemberResult>(
      new AddOrganizationMemberCommand(
        principal.userId,
        organizationId,
        body.memberUserId,
      ),
    );

    return AddOrganizationMemberResponseDto.from(result);
  }

  @Post('invitations')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create a membership invitation',
    description:
      'Creates a pending organization or branch membership invitation and queues an invitation email for asynchronous delivery.',
  })
  @ApiCreatedResponse({
    description: 'Membership invitation successfully created.',
    type: CreateMembershipInvitationResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Invalid email, invitation scope, or branch ID.',
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiForbiddenResponse({
    description:
      'The actor is not allowed to create this membership invitation.',
  })
  @ApiNotFoundResponse({
    description: 'Organization or branch not found.',
  })
  @ApiConflictResponse({
    description:
      'Organization is suspended, branch is inactive, or a pending invitation already exists.',
  })
  async createMembershipInvitation(
    @Param('organizationId') organizationId: string,
    @Body() body: CreateMembershipInvitationDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateMembershipInvitationResponseDto> {
    let input: CreateMembershipInvitationCommandInput;

    if (body.scope === MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION) {
      input = {
        email: body.email,
        scope: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
      };
    } else {
      input = {
        email: body.email,
        scope: MEMBERSHIP_INVITATION_SCOPE.BRANCH,
        branchId: body.branchId!,
      };
    }

    const result =
      await this.commandBus.execute<CreateMembershipInvitationResult>(
        new CreateMembershipInvitationCommand(
          principal.userId,
          organizationId,
          input,
        ),
      );

    return CreateMembershipInvitationResponseDto.from(result);
  }

  @Get('invitations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List Membership Invitations',
    description:
      'Retrieves a paginated list of membership invitations for the organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiOkResponse({
    description: 'Membership invitations retrieved successfully.',
    type: GetMembershipInvitationsResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view membership invitations.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getMembershipInvitations(
    @Param('organizationId') organizationId: string,
    @Query() query: GetMembershipInvitationsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetMembershipInvitationsResponseDto> {
    const result = await this.queryBus.execute(
      new GetMembershipInvitationsQuery({
        actorUserId: principal.userId,
        organizationId,
        ...(query.branchId === undefined ? {} : { branchId: query.branchId }),
        ...(query.scope === undefined ? {} : { scope: query.scope }),
        ...(query.status === undefined ? {} : { status: query.status }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetMembershipInvitationsResponseDto.from(result);
  }

  @Patch('invitations/:invitationId/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Revoke a Membership Invitation',
    description: 'Revokes a pending membership invitation.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'invitationId',
    description: 'The Membership Invitation identifier.',
  })
  @ApiOkResponse({
    description: 'Membership invitation revoked successfully.',
    type: CreateMembershipInvitationResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The actor is not authorized to revoke this membership invitation.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Membership Invitation was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The Organization is suspended or the invitation is expired or already accepted.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async revokeMembershipInvitation(
    @Param('organizationId') organizationId: string,
    @Param('invitationId') invitationId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateMembershipInvitationResponseDto> {
    const result = await this.commandBus.execute(
      new RevokeMembershipInvitationCommand(
        principal.userId,
        organizationId,
        invitationId,
      ),
    );

    return CreateMembershipInvitationResponseDto.from(result);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List Organization Members',
    description:
      'Retrieves a paginated list of memberships belonging to the organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiOkResponse({
    description: 'Organization members retrieved successfully.',
    type: GetOrganizationMembersResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view organization members.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getOrganizationMembers(
    @Param('organizationId') organizationId: string,
    @Query() query: GetOrganizationMembersQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetOrganizationMembersResponseDto> {
    const result = await this.queryBus.execute(
      new GetOrganizationMembersQuery({
        actorUserId: principal.userId,
        organizationId,
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.search === undefined ? {} : { search: query.search }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetOrganizationMembersResponseDto.from(result);
  }

  @Get(':membershipId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Organization Member By ID',
    description: 'Retrieves details of a specific organization membership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'membershipId',
    description: 'The Organization Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Organization member retrieved successfully.',
    type: GetOrganizationMemberByIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view organization members.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Organization Membership was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getOrganizationMemberById(
    @Param('organizationId') organizationId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetOrganizationMemberByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetOrganizationMemberByIdQuery({
        actorUserId: principal.userId,
        organizationId,
        membershipId,
      }),
    );

    return GetOrganizationMemberByIdResponseDto.from(result);
  }

  @Patch(':membershipId/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activate an Organization Member',
    description:
      'Activates a suspended or invited organization membership after verifying the target user account is active.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'membershipId',
    description: 'The Organization Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Organization membership activated successfully.',
    type: AddOrganizationMemberResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The actor is not authorized to update organization memberships.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'The Organization, Organization Membership, or target User was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The Organization is suspended, user is not active, or membership is removed.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activateOrganizationMember(
    @Param('organizationId') organizationId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddOrganizationMemberResponseDto> {
    const result = await this.commandBus.execute(
      new ActivateOrganizationMemberCommand(
        principal.userId,
        organizationId,
        membershipId,
      ),
    );

    return AddOrganizationMemberResponseDto.from(result);
  }

  @Patch(':membershipId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Suspend an Organization Member',
    description:
      'Suspends an active non-owner organization membership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'membershipId',
    description: 'The Organization Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Organization membership suspended successfully.',
    type: AddOrganizationMemberResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The actor is not authorized to update organization memberships.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Organization Membership was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Organization is suspended, target is the organization owner, or membership is not active.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async suspendOrganizationMember(
    @Param('organizationId') organizationId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddOrganizationMemberResponseDto> {
    const result = await this.commandBus.execute(
      new SuspendOrganizationMemberCommand(
        principal.userId,
        organizationId,
        membershipId,
      ),
    );

    return AddOrganizationMemberResponseDto.from(result);
  }

  @Patch(':membershipId/remove')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove an Organization Member',
    description:
      'Logically removes a non-owner organization membership.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiParam({
    name: 'membershipId',
    description: 'The Organization Membership identifier.',
  })
  @ApiOkResponse({
    description: 'Organization membership removed successfully.',
    type: AddOrganizationMemberResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'The actor is not authorized to remove organization members.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The Organization or Organization Membership was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Organization is suspended or target is the organization owner.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async removeOrganizationMember(
    @Param('organizationId') organizationId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AddOrganizationMemberResponseDto> {
    const result = await this.commandBus.execute(
      new RemoveOrganizationMemberCommand(
        principal.userId,
        organizationId,
        membershipId,
      ),
    );

    return AddOrganizationMemberResponseDto.from(result);
  }
}
